import type { GoalsBackend } from '../api';
import { buildBackup, parseBackup, planImport } from '../core/backup';
import { SEED_AREAS } from '../core/constants';
import * as shelf from '../core/books';
import * as cal from '../core/calendar';
import { buildToday } from '../core/calendar/today';
import * as content from '../core/content';
import * as ops from '../core/goals';
import { bookWant, contentWant, isLinkable, planSource, planWant, requireLinkable, requireManualEntry, sourcedEntryId, syncSourcedEntry, type SourceWant } from '../core/links';
import { patchMandala, patchMandalaPillar } from '../core/mandala';
import { buildAreaSummary, buildDashboard, buildGoalProgress, computeTrend } from '../core/progress';
import type { AppSettings, BackupData, Book, ContentItem, EntrySource, Goal, Mandala, MilestoneGoal, Plan, PlanState, ProgressEntry } from '../core/types';
import { buildMovement, patchMovement, sortMovements } from '../core/money';
import { buildResearch, patchResearch, sortResearch } from '../core/research';
import { buildTask, patchTask, tasksOn, toggleTask } from '../core/tasks';
import { today } from '../core/utils/dates';
import { DataError, guard } from '../core/utils/errors';
import { bookFilterSchema, contentFilterSchema, contentStageSchema, entryRangeSchema, importModeSchema } from '../core/validation';
import { getStorageEstimate, GoalsDB, requestPersistentStorage } from './database';
import { DEMO_META_KEY, hasUserData, renameLegacyAreas, withDemo, withoutDemo, type DemoState } from '../core/demo';
import { createDemoData } from '../mock/demoData';
import { SHARING_META_KEY } from '../sync/mirror';

/**
 * GoalsBackend on IndexedDB. The rules live in core/; this file only loads, saves and keeps every
 * read-then-write inside one transaction, so that a failure or a second tab cannot leave
 * half-applied changes.
 */
export interface DexieBackendOptions {
  /** Fill an empty app with the example data on first start (the app does; tests usually don't). */
  seedDemo?: boolean;
}

export function createDexieBackend(db: GoalsDB = new GoalsDB(), options: DexieBackendOptions = {}): GoalsBackend {
  const findArea = async (id: string) => ops.requireFound(await db.areas.get(id), 'Area', id);
  const findGoal = async (id: string) => ops.requireFound(await db.goals.get(id), 'Goal', id);
  const findEntry = async (id: string) => ops.requireFound(await db.entries.get(id), 'Entry', id);
  const entriesOf = (goalId: string) => db.entries.where('goalId').equals(goalId).toArray();
  // One small record, so it lives in `meta` instead of a table of its own.
  const readMandala = async () => ((await db.meta.get('mandala'))?.value as Mandala | undefined) ?? null;
  const saveMandala = async (mandala: Mandala) => {
    await db.meta.put({ key: 'mandala', value: mandala });
    return mandala;
  };
  const readSettings = async () => ((await db.meta.get('settings'))?.value as AppSettings | undefined) ?? {};
  const findContent = async (id: string) => ops.requireFound(await db.content.get(id), 'Content', id);
  const readAll = async (): Promise<BackupData> => {
    const mandala = await readMandala();
    return {
      areas: await db.areas.toArray(),
      goals: await db.goals.toArray(),
      entries: await db.entries.toArray(),
      ...(mandala ? { mandala } : {}),
      content: await db.content.toArray(),
      inbox: await db.inbox.toArray(),
      settings: await readSettings(),
      plans: await db.plans.toArray(),
      planStates: await db.planStates.toArray(),
      priorities: await db.priorities.toArray(),
      books: await db.books.toArray(),
      tasks: await db.tasks.toArray(),
      research: await db.research.toArray(),
      movements: await db.movements.toArray(),
    };
  };

  const tables = [db.areas, db.goals, db.entries, db.meta, db.content, db.inbox, db.plans, db.planStates, db.priorities, db.books, db.tasks, db.research, db.movements];
  const read = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('r', tables, fn));
  const write = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('rw', tables, fn));

  /** Replaces all the data with `next` (inside the caller's transaction, so all or nothing). */
  const writeAll = async (next: BackupData) => {
    await Promise.all([
      ...[db.areas, db.goals, db.entries, db.content, db.inbox, db.plans, db.planStates, db.priorities, db.books, db.tasks, db.research, db.movements].map((t) => t.clear()),
      db.meta.delete('mandala'),
    ]);
    await db.areas.bulkPut(next.areas);
    await db.goals.bulkPut(next.goals);
    await db.entries.bulkPut(next.entries);
    await db.content.bulkPut(next.content ?? []);
    await db.inbox.bulkPut(next.inbox ?? []);
    await db.plans.bulkPut(next.plans ?? []);
    await db.planStates.bulkPut(next.planStates ?? []);
    await db.priorities.bulkPut(next.priorities ?? []);
    await db.books.bulkPut(next.books ?? []);
    await db.tasks.bulkPut(next.tasks ?? []);
    await db.research.bulkPut(next.research ?? []);
    await db.movements.bulkPut(next.movements ?? []);
    await db.meta.put({ key: 'settings', value: next.settings ?? {} });
    if (next.mandala) await saveMandala(next.mandala);
  };
  const readDemoState = async () => (await db.meta.get(DEMO_META_KEY))?.value as DemoState | undefined;
  const saveDemoState = (state: DemoState) => db.meta.put({ key: DEMO_META_KEY, value: state });

  /** Keeps a source's entry in line with what it wants (core/links). */
  const syncSource = async (source: EntrySource, want: SourceWant | null) => {
    const change = syncSourcedEntry(
      source,
      want,
      want ? await db.goals.get(want.goalId) : undefined,
      await db.entries.get(sourcedEntryId(source)),
      want ? await entriesOf(want.goalId) : [],
    );
    if (change.remove) await db.entries.delete(change.remove);
    if (change.put) await db.entries.put(change.put);
  };
  const syncContent = (item: ContentItem) => syncSource({ type: 'content', id: item.id }, contentWant(item));
  const findBook = async (id: string) => ops.requireFound(await db.books.get(id), 'Book', id);
  const saveBook = async (book: Book) => {
    if (book.goalId) requireLinkable(await findGoal(book.goalId));
    await syncSource({ type: 'book', id: book.id }, bookWant(book));
    await db.books.put(book);
    return book;
  };
  const findPlan = async (id: string) => ops.requireFound(await db.plans.get(id), 'Plan', id);
  const statesOf = (planId: string) => db.planStates.where('planId').equals(planId).toArray();
  const checkPlanLinks = async (plan: Plan) => {
    if (plan.goalId) requireLinkable(await findGoal(plan.goalId));
    if (plan.contentId) await findContent(plan.contentId);
  };
  const saveState = async (state: PlanState) => {
    if (cal.isEmptyState(state)) await db.planStates.delete(state.id);
    else await db.planStates.put(state);
  };
  const occurrence = async (plan: Plan, date: string) => {
    const s = await db.planStates.get(cal.planStateId(plan.id, date));
    return { plan, date, done: !!s?.doneAt, skipped: !!s?.skipped };
  };
  const readPriorities = async (date: string) => (await db.priorities.get(date)) ?? cal.emptyPriorities(date);
  const saveContent = async (item: ContentItem) => {
    await db.content.put(item);
    await syncContent(item);
    return item;
  };
  /** A goal that sources count toward must stay linkable. */
  const assertLinksAllowed = async (goal: Goal) => {
    if (isLinkable(goal)) return;
    const linked =
      (await db.content.where('goalId').equals(goal.id).count()) +
      (await db.plans.where('goalId').equals(goal.id).count()) +
      (await db.books.where('goalId').equals(goal.id).count()) +
      ([(await readSettings()).contentGoalId, (await readSettings()).readingGoalId].includes(goal.id) ? 1 : 0);
    if (linked) throw new DataError('CONFLICT', `"${goal.title}" has cards or plans counting toward it, so it must stay a habit or a numeric goal that adds up. Unlink them first`);
  };

  const saveGoal = async <G extends Goal>(goal: G): Promise<G> => {
    await db.goals.put(goal);
    return goal;
  };
  const saveEntry = async (entry: ProgressEntry) => {
    await db.entries.put(entry);
    return entry;
  };
  const editMilestones = (context: string, goalId: string, change: (goal: MilestoneGoal) => MilestoneGoal) =>
    write(context, async () => saveGoal(change(ops.requireMilestoneGoal(await findGoal(goalId)))));

  return {
    initializeApp: () =>
      write('Start the app', async () => {
        let seededAreas = 0;
        // The flag, not an empty table, decides: areas the user deleted must not come back.
        if (!(await db.meta.get('areasSeeded'))) {
          await db.areas.bulkPut([...SEED_AREAS]);
          await db.meta.put({ key: 'areasSeeded', value: true });
          seededAreas = SEED_AREAS.length;
        } else {
          await db.areas.bulkPut(renameLegacyAreas(await db.areas.toArray()));
        }
        if (!options.seedDemo || (await readDemoState())) return { seededAreas, demoLoaded: false };
        const current = await readAll();
        if (hasUserData(current)) {
          await saveDemoState('skipped');
          return { seededAreas, demoLoaded: false };
        }
        await writeAll(withDemo(current, createDemoData()));
        await saveDemoState('active');
        return { seededAreas, demoLoaded: true };
      }),
    getDemoStatus: () => read('Check the example data', async () => ({ active: (await readDemoState()) === 'active' })),
    clearDemoData: () =>
      write('Remove the example data', async () => {
        if ((await readDemoState()) !== 'active') return { removed: 0 };
        const { data, removed } = withoutDemo(await readAll(), createDemoData());
        await writeAll(data);
        await saveDemoState('cleared');
        return { removed };
      }),
    requestPersistentStorage,
    getStorageEstimate,

    listAreas: () => read('List areas', async () => ops.sortAreas(await db.areas.toArray())),
    createArea: (input) =>
      write('Create area', async () => {
        const area = ops.buildArea(input, await db.areas.toArray());
        await db.areas.add(area);
        return area;
      }),
    updateArea: (id, patch) =>
      write('Update area', async () => {
        const area = ops.patchArea(await findArea(id), patch);
        await db.areas.put(area);
        return area;
      }),
    deleteArea: (id) =>
      write('Delete area', async () => {
        ops.assertAreaEmpty(await findArea(id), await db.goals.where('areaId').equals(id).count());
        await db.areas.delete(id);
      }),

    listGoals: ({ areaId, status } = {}) =>
      read('List goals', async () => {
        const goals = await db.goals.toArray();
        return ops.sortGoals(goals.filter((g) => (!areaId || g.areaId === areaId) && (!status || g.status === status)));
      }),
    getGoal: (id) => read('Get goal', () => findGoal(id)),
    createGoal: (input) =>
      write('Create goal', async () => {
        const goal = ops.buildGoal(input);
        await findArea(goal.areaId);
        return saveGoal(goal);
      }),
    updateGoal: (id, patch) =>
      write('Update goal', async () => {
        const goal = ops.patchGoal(await findGoal(id), patch);
        await findArea(goal.areaId);
        await assertLinksAllowed(goal);
        return saveGoal(goal);
      }),
    archiveGoal: (id) => write('Archive goal', async () => saveGoal(ops.patchGoal(await findGoal(id), { status: 'archived' }))),
    deleteGoal: (id) =>
      write('Delete goal', async () => {
        await findGoal(id);
        await db.entries.where('goalId').equals(id).delete();
        await db.goals.delete(id);
        // Cards keep existing, just without a goal.
        const now = new Date().toISOString();
        await db.content.where('goalId').equals(id).modify((c) => {
          delete c.goalId;
          c.updatedAt = now;
        });
        await db.plans.where('goalId').equals(id).modify((p) => {
          delete p.goalId;
          p.updatedAt = now;
        });
        await db.books.where('goalId').equals(id).modify((bk) => {
          delete bk.goalId;
          bk.updatedAt = now;
        });
        const settings = await readSettings();
        const cleared = content.patchSettings(settings, {
          ...(settings.contentGoalId === id ? { contentGoalId: null } : {}),
          ...(settings.readingGoalId === id ? { readingGoalId: null } : {}),
        });
        await db.meta.put({ key: 'settings', value: cleared });
      }),

    logProgress: (goalId, input) =>
      write('Log progress', async () => saveEntry(ops.buildEntry(await findGoal(goalId), input, await entriesOf(goalId)))),
    updateEntry: (entryId, patch) => write('Update entry', async () => saveEntry(ops.patchEntry(requireManualEntry(await findEntry(entryId)), patch))),
    deleteEntry: (entryId) =>
      write('Delete entry', async () => {
        requireManualEntry(await findEntry(entryId));
        await db.entries.delete(entryId);
      }),
    listEntries: (goalId, range = {}) =>
      read('List entries', async () => {
        const { from = '', to = '\uffff' } = entryRangeSchema.parse(range);
        ops.requireEntryGoal(await findGoal(goalId));
        if (from > to) return [];
        return ops.sortEntries(await db.entries.where('[goalId+date]').between([goalId, from], [goalId, to], true, true).toArray());
      }),

    checkIn: (goalId, date) => write('Check in', async () => saveEntry(ops.buildCheckIn(await findGoal(goalId), date, await entriesOf(goalId)))),
    undoCheckIn: (goalId, date) =>
      write('Undo check-in', async () => {
        ops.requireHabit(await findGoal(goalId));
        const entry = ops.requireFound((await entriesOf(goalId)).find((e) => e.date === date), 'Check-in', `${goalId} on ${date}`);
        await db.entries.delete(requireManualEntry(entry).id);
      }),

    addMilestone: (goalId, input) => editMilestones('Add milestone', goalId, (g) => ops.addMilestoneTo(g, input)),
    updateMilestone: (goalId, id, patch) => editMilestones('Update milestone', goalId, (g) => ops.patchMilestone(g, id, patch)),
    toggleMilestone: (goalId, id) => editMilestones('Toggle milestone', goalId, (g) => ops.toggleMilestoneIn(g, id)),
    reorderMilestones: (goalId, ids) => editMilestones('Reorder milestones', goalId, (g) => ops.reorderMilestonesIn(g, ids)),
    removeMilestone: (goalId, id) => editMilestones('Remove milestone', goalId, (g) => ops.removeMilestoneFrom(g, id)),

    getGoalProgress: (goalId, date) => read('Get progress', async () => buildGoalProgress(await findGoal(goalId), await entriesOf(goalId), date)),
    getAreaSummary: (areaId, date) =>
      read('Get area summary', async () => {
        const { goals, entries } = await readAll();
        return buildAreaSummary(await findArea(areaId), goals, entries, date);
      }),
    getDashboard: (date) => read('Get dashboard', async () => buildDashboard(await readAll(), date)),
    getGoalTrend: (goalId) => read('Get trend', async () => computeTrend(await findGoal(goalId), await entriesOf(goalId))),

    getMandala: () => read('Get mandala chart', readMandala),
    updateMandala: (patch) => write('Update mandala chart', async () => saveMandala(patchMandala(await readMandala(), patch))),
    updateMandalaPillar: (index, patch) =>
      write('Update mandala chart', async () => saveMandala(patchMandalaPillar(await readMandala(), index, patch))),
    clearMandala: () => write('Clear mandala chart', () => db.meta.delete('mandala')),

    listContent: (filter = {}) =>
      read('List content', async () => {
        const { stage } = contentFilterSchema.parse(filter);
        return content.sortContent(stage ? await db.content.where('stage').equals(stage).toArray() : await db.content.toArray());
      }),
    getContent: (id) => read('Get content', () => findContent(id)),
    createContent: (input) =>
      write('Create content', async () => {
        const item = content.buildContent(input, await readSettings(), await db.content.toArray());
        if (item.goalId) requireLinkable(await findGoal(item.goalId));
        await db.content.add(item);
        return item;
      }),
    updateContent: (id, patch) =>
      write('Update content', async () => {
        const item = content.patchContent(await findContent(id), patch);
        if (item.goalId) requireLinkable(await findGoal(item.goalId));
        return saveContent(item);
      }),
    moveContent: (id, stage, options) =>
      write('Move content', async () => {
        const changed = content.moveContentIn(await db.content.toArray(), id, contentStageSchema.parse(stage), options);
        await db.content.bulkPut(changed);
        const moved = changed.find((c) => c.id === id)!;
        await syncContent(moved);
        return moved;
      }),
    deleteContent: (id) =>
      write('Delete content', async () => {
        const item = await findContent(id);
        await db.entries.delete(sourcedEntryId({ type: 'content', id }));
        await db.content.delete(id);
        const now = new Date().toISOString();
        await db.plans.where('contentId').equals(id).modify((p) => {
          delete p.contentId;
          p.updatedAt = now;
        });
        await db.content.bulkPut(content.closeGap(await db.content.toArray(), item));
      }),
    listContentTopics: () => read('List topics', async () => content.contentTopics(await db.content.toArray())),

    captureThought: (text) =>
      write('Capture', async () => {
        const item = content.buildInboxItem(text);
        await db.inbox.add(item);
        return item;
      }),
    listInbox: () => read('List inbox', async () => content.sortInbox(await db.inbox.toArray())),
    deleteInboxItem: (id) =>
      write('Delete inbox item', async () => {
        ops.requireFound(await db.inbox.get(id), 'Inbox item', id);
        await db.inbox.delete(id);
      }),
    inboxToContent: (id, input = {}) =>
      write('Turn into content', async () => {
        const thought = ops.requireFound(await db.inbox.get(id), 'Inbox item', id);
        const item = content.buildContent(content.contentFromThought(thought, input), await readSettings(), await db.content.toArray());
        if (item.goalId) requireLinkable(await findGoal(item.goalId));
        await db.content.add(item);
        await db.inbox.delete(id);
        return item;
      }),

    listPlans: (start, end) => read('List plans', async () => cal.expandPlans(await db.plans.toArray(), await db.planStates.toArray(), start, end)),
    getPlan: (id) => read('Get plan', () => findPlan(id)),
    createPlan: (input) =>
      write('Create plan', async () => {
        const plan = cal.buildPlan(input);
        await checkPlanLinks(plan);
        await db.plans.add(plan);
        return plan;
      }),
    updatePlan: (id, patch) =>
      write('Update plan', async () => {
        const plan = cal.patchPlan(await findPlan(id), patch);
        await checkPlanLinks(plan);
        const states = await statesOf(id);
        const dropped = new Set(cal.droppedStates(plan, states).map((s) => s.id));
        for (const s of states) {
          if (dropped.has(s.id)) {
            await db.entries.delete(sourcedEntryId(planSource(s)));
            await db.planStates.delete(s.id);
          } else await syncSource(planSource(s), planWant(plan, s));
        }
        await db.plans.put(plan);
        return plan;
      }),
    deletePlan: (id) =>
      write('Delete plan', async () => {
        await findPlan(id);
        for (const s of await statesOf(id)) await db.entries.delete(sourcedEntryId(planSource(s)));
        await db.planStates.where('planId').equals(id).delete();
        await db.plans.delete(id);
      }),
    togglePlanDone: (planId, date) =>
      write('Tick plan', async () => {
        const plan = await findPlan(planId);
        const state = cal.toggleDone(plan, date, await db.planStates.get(cal.planStateId(planId, date)));
        await syncSource(planSource(state), planWant(plan, state));
        await saveState(state);
        return occurrence(plan, date);
      }),
    setPlanSkipped: (planId, date, skipped) =>
      write('Skip plan', async () => {
        const plan = await findPlan(planId);
        const state = cal.setSkipped(plan, date, await db.planStates.get(cal.planStateId(planId, date)), skipped);
        await syncSource(planSource(state), planWant(plan, state));
        await saveState(state);
        return occurrence(plan, date);
      }),

    getToday: (date) => read('Get today', async () => buildToday(await readAll(), date ?? today())),
    listMovements: () => read('List movements', async () => sortMovements(await db.movements.toArray())),
    createMovement: (input) =>
      write('Create movement', async () => {
        const item = buildMovement(input, await readSettings());
        await db.movements.put(item);
        return item;
      }),
    updateMovement: (id, patch) =>
      write('Update movement', async () => {
        const item = patchMovement(ops.requireFound(await db.movements.get(id), 'Movement', id), patch);
        await db.movements.put(item);
        return item;
      }),
    deleteMovement: (id) =>
      write('Delete movement', async () => {
        ops.requireFound(await db.movements.get(id), 'Movement', id);
        await db.movements.delete(id);
      }),
    listResearch: () => read('List research', async () => sortResearch(await db.research.toArray())),
    createResearch: (input) =>
      write('Create research', async () => {
        const item = buildResearch(input, await readSettings());
        await db.research.put(item);
        return item;
      }),
    updateResearch: (id, patch) =>
      write('Update research', async () => {
        const item = patchResearch(ops.requireFound(await db.research.get(id), 'Research', id), patch);
        await db.research.put(item);
        return item;
      }),
    deleteResearch: (id) =>
      write('Delete research', async () => {
        ops.requireFound(await db.research.get(id), 'Research', id);
        await db.research.delete(id);
      }),
    listTasks: (date) => read('List tasks', async () => tasksOn(await db.tasks.toArray(), date ?? today())),
    createTask: (input) =>
      write('Create task', async () => {
        const task = buildTask(input);
        await db.tasks.add(task);
        return task;
      }),
    updateTask: (id, patch) =>
      write('Update task', async () => {
        const task = patchTask(ops.requireFound(await db.tasks.get(id), 'Task', id), patch);
        await db.tasks.put(task);
        return task;
      }),
    toggleTask: (id, date) =>
      write('Tick task', async () => {
        const task = toggleTask(ops.requireFound(await db.tasks.get(id), 'Task', id), date ?? today());
        await db.tasks.put(task);
        return task;
      }),
    deleteTask: (id) =>
      write('Delete task', async () => {
        ops.requireFound(await db.tasks.get(id), 'Task', id);
        await db.tasks.delete(id);
      }),
    getPriorities: (date) => read('Get priorities', () => readPriorities(date)),
    setPriority: (date, slot, text) =>
      write('Set priority', async () => {
        const day = cal.setPrioritySlot(await readPriorities(date), slot, text);
        await db.priorities.put(day);
        return day;
      }),
    togglePriority: (date, slot) =>
      write('Tick priority', async () => {
        const day = cal.togglePrioritySlot(await readPriorities(date), slot);
        await db.priorities.put(day);
        return day;
      }),
    inboxToPlan: (id, { date, time, type }) =>
      write('Turn into plan', async () => {
        const thought = ops.requireFound(await db.inbox.get(id), 'Inbox item', id);
        const plan = cal.buildPlan(cal.planFromThought(thought, { date, ...(time ? { time } : {}), ...(type ? { type } : {}) }));
        await db.plans.add(plan);
        await db.inbox.delete(id);
        return plan;
      }),
    inboxToPriority: (id, date) =>
      write('Turn into priority', async () => {
        const thought = ops.requireFound(await db.inbox.get(id), 'Inbox item', id);
        const current = await readPriorities(date);
        const day = cal.setPrioritySlot(current, cal.firstFreeSlot(current), cal.priorityFromThought(thought));
        await db.priorities.put(day);
        await db.inbox.delete(id);
        return day;
      }),

    listBooks: (filter = {}) =>
      read('List books', async () => {
        const { status } = bookFilterSchema.parse(filter);
        return shelf.sortBooks(status ? await db.books.where('status').equals(status).toArray() : await db.books.toArray());
      }),
    getBook: (id) => read('Get book', () => findBook(id)),
    createBook: (input) => write('Add book', async () => saveBook(shelf.buildBook(input, await readSettings()))),
    updateBook: (id, patch) => write('Update book', async () => saveBook(shelf.patchBook(await findBook(id), patch))),
    setBookStatus: (id, status, options = {}) => write('Move book', async () => saveBook(shelf.setStatus(await findBook(id), status, options.date))),
    deleteBook: (id) =>
      write('Delete book', async () => {
        await findBook(id);
        await db.entries.delete(sourcedEntryId({ type: 'book', id }));
        await db.books.delete(id);
      }),

    getSettings: () => read('Get settings', readSettings),
    updateSettings: (patch) =>
      write('Update settings', async () => {
        const settings = content.patchSettings(await readSettings(), patch);
        if (settings.contentGoalId) requireLinkable(await findGoal(settings.contentGoalId));
        if (settings.readingGoalId) requireLinkable(await findGoal(settings.readingGoalId));
        await db.meta.put({ key: 'settings', value: settings });
        return settings;
      }),

    exportData: () => read('Export data', async () => buildBackup(await readAll())),
    importData: (file, options) =>
      guard('Import data', async () => {
        const mode = importModeSchema.parse(options?.mode);
        const { data } = parseBackup(file);
        return write('Import data', async () => {
          // It would delete the shared cards for the other person too.
          if (mode === 'replace' && (await db.meta.get(SHARING_META_KEY))) throw new DataError('CONFLICT', 'Stop sharing before replacing all the data');
          const { data: next, result } = planImport(data, await readAll(), mode);
          // The plan is the complete data: rewrite everything (one transaction, so all or nothing).
          await writeAll(next);
          return result;
        });
      }),
  };
}
