import type { GoalsBackend } from '../api';
import { buildBackup, parseBackup, planImport } from '../core/backup';
import { SEED_AREAS } from '../core/constants';
import * as shelf from '../core/books';
import * as cal from '../core/calendar';
import { buildMovement, patchMovement, sortMovements } from '../core/money';
import { buildResearch, patchResearch, sortResearch } from '../core/research';
import { buildTask, patchTask, tasksOn, toggleTask } from '../core/tasks';
import { buildToday } from '../core/calendar/today';
import * as content from '../core/content';
import * as ops from '../core/goals';
import { bookWant, contentWant, isLinkable, planSource, planWant, requireLinkable, requireManualEntry, sourcedEntryId, syncSourcedEntry, type SourceWant } from '../core/links';
import { patchMandala, patchMandalaPillar } from '../core/mandala';
import { buildAreaSummary, buildDashboard, buildGoalProgress, computeTrend } from '../core/progress';
import type { AppSettings, BackupData, Book, ContentItem, EntrySource, Goal, Mandala, MilestoneGoal, Plan, PlanState, ProgressEntry } from '../core/types';
import { today } from '../core/utils/dates';
import { DataError, guard } from '../core/utils/errors';
import { bookFilterSchema, contentFilterSchema, contentStageSchema, entryRangeSchema, importModeSchema } from '../core/validation';
import { createDemoData } from './demoData';
import { hasUserData, renameLegacyAreas, withDemo, withoutDemo, type DemoState } from '../core/demo';

export interface MemoryBackendOptions {
  /** With `initial = null`: fill the empty app with the example data on initializeApp, like the real app. */
  seedDemo?: boolean;
}

/**
 * In-memory GoalsBackend for UI development and tests, forgetting everything on reload.
 * No `initial`: it starts with the example data (still removable with clearDemoData).
 * `null`: a first start with nothing in it. Anything else: that data, with no example data.
 */
export function createMemoryBackend(given?: BackupData | null, options: MemoryBackendOptions = {}): GoalsBackend {
  const initial = given === undefined ? createDemoData() : given;
  let demoState: DemoState | undefined = given === undefined ? 'active' : given === null ? undefined : 'skipped';
  const areas = new Map(initial?.areas.map((a) => [a.id, a]));
  const goals = new Map(initial?.goals.map((g) => [g.id, g]));
  const entries = new Map(initial?.entries.map((e) => [e.id, e]));
  let mandala: Mandala | null = initial?.mandala ?? null;
  const cards = new Map(initial?.content?.map((c) => [c.id, c]));
  const inbox = new Map(initial?.inbox?.map((i) => [i.id, i]));
  let settings: AppSettings = initial?.settings ?? {};
  const plans = new Map(initial?.plans?.map((p) => [p.id, p]));
  const planStates = new Map(initial?.planStates?.map((p) => [p.id, p]));
  const priorities = new Map(initial?.priorities?.map((p) => [p.date, p]));
  const books = new Map(initial?.books?.map((b) => [b.id, b]));
  const tasks = new Map(initial?.tasks?.map((t) => [t.id, t]));
  const research = new Map(initial?.research?.map((r) => [r.id, r]));
  const movements = new Map(initial?.movements?.map((m) => [m.id, m]));
  let seeded = initial !== null;

  const findArea = (id: string) => ops.requireFound(areas.get(id), 'Area', id);
  const findGoal = (id: string) => ops.requireFound(goals.get(id), 'Goal', id);
  const findEntry = (id: string) => ops.requireFound(entries.get(id), 'Entry', id);
  const entriesOf = (goalId: string) => [...entries.values()].filter((e) => e.goalId === goalId);
  const findContent = (id: string) => ops.requireFound(cards.get(id), 'Content', id);
  const all = (): BackupData => ({
    areas: [...areas.values()],
    goals: [...goals.values()],
    entries: [...entries.values()],
    ...(mandala ? { mandala } : {}),
    content: [...cards.values()],
    inbox: [...inbox.values()],
    settings,
    plans: [...plans.values()],
    planStates: [...planStates.values()],
    priorities: [...priorities.values()],
    books: [...books.values()],
    tasks: [...tasks.values()],
    research: [...research.values()],
    movements: [...movements.values()],
  });

  const replaceAll = (next: BackupData) => {
    [areas, goals, entries, cards, inbox, plans, planStates, priorities, books, tasks, research, movements].forEach((table) => table.clear());
    next.areas.forEach((a) => areas.set(a.id, a));
    next.goals.forEach((g) => goals.set(g.id, g));
    next.entries.forEach((e) => entries.set(e.id, e));
    next.content?.forEach((c) => cards.set(c.id, c));
    next.inbox?.forEach((i) => inbox.set(i.id, i));
    next.plans?.forEach((p) => plans.set(p.id, p));
    next.planStates?.forEach((p) => planStates.set(p.id, p));
    next.priorities?.forEach((p) => priorities.set(p.date, p));
    next.books?.forEach((bk) => books.set(bk.id, bk));
    next.research?.forEach((r) => research.set(r.id, r));
    next.movements?.forEach((m) => movements.set(m.id, m));
    next.tasks?.forEach((t) => tasks.set(t.id, t));
    settings = next.settings ?? {};
    mandala = next.mandala ?? null;
  };

  /** Validates first, then applies: a failing call changes nothing. */
  const planSync = (source: EntrySource, want: SourceWant | null) =>
    syncSourcedEntry(source, want, want ? goals.get(want.goalId) : undefined, entries.get(sourcedEntryId(source)), want ? entriesOf(want.goalId) : []);
  const syncPlan = (item: ContentItem) => planSync({ type: 'content', id: item.id }, contentWant(item));
  const findBook = (id: string) => ops.requireFound(books.get(id), 'Book', id);
  const saveBook = (book: Book) => {
    if (book.goalId) requireLinkable(findGoal(book.goalId));
    const sync = planSync({ type: 'book', id: book.id }, bookWant(book));
    books.set(book.id, book);
    applySync(sync);
    return book;
  };
  const findPlan = (id: string) => ops.requireFound(plans.get(id), 'Plan', id);
  const statesOf = (planId: string) => [...planStates.values()].filter((s) => s.planId === planId);
  const checkPlanLinks = (plan: Plan) => {
    if (plan.goalId) requireLinkable(findGoal(plan.goalId));
    if (plan.contentId) findContent(plan.contentId);
  };
  const saveState = (state: PlanState) => (cal.isEmptyState(state) ? planStates.delete(state.id) : planStates.set(state.id, state));
  const occurrence = (plan: Plan, date: string) => {
    const s = planStates.get(cal.planStateId(plan.id, date));
    return { plan, date, done: !!s?.doneAt, skipped: !!s?.skipped };
  };
  const readPriorities = (date: string) => priorities.get(date) ?? cal.emptyPriorities(date);
  const applySync = ({ put, remove }: ReturnType<typeof syncPlan>) => {
    if (remove) entries.delete(remove);
    if (put) entries.set(put.id, put);
  };
  const assertLinksAllowed = (goal: Goal) => {
    if (isLinkable(goal)) return;
    const linked =
      [...cards.values()].filter((c) => c.goalId === goal.id).length +
      [...plans.values()].filter((p) => p.goalId === goal.id).length +
      [...books.values()].filter((bk) => bk.goalId === goal.id).length +
      ([settings.contentGoalId, settings.readingGoalId].includes(goal.id) ? 1 : 0);
    if (linked) throw new DataError('CONFLICT', `"${goal.title}" has cards or plans counting toward it, so it must stay a habit or a numeric goal that adds up. Unlink them first`);
  };

  /** Clones the result, as IndexedDB does, so that callers cannot modify the stored data. */
  const run = <T>(context: string, fn: () => T): Promise<T> => guard(context, async () => structuredClone(fn()));

  const saveGoal = <G extends Goal>(goal: G): G => {
    goals.set(goal.id, goal);
    return goal;
  };
  const saveEntry = (entry: ProgressEntry) => {
    entries.set(entry.id, entry);
    return entry;
  };
  const editMilestones = (context: string, goalId: string, change: (goal: MilestoneGoal) => MilestoneGoal) =>
    run(context, () => saveGoal(change(ops.requireMilestoneGoal(findGoal(goalId)))));

  return {
    initializeApp: () =>
      run('Start the app', () => {
        let seededAreas = 0;
        if (!seeded) {
          seeded = true;
          SEED_AREAS.forEach((a) => areas.set(a.id, a));
          seededAreas = SEED_AREAS.length;
        } else {
          renameLegacyAreas([...areas.values()]).forEach((a) => areas.set(a.id, a));
        }
        if (!options.seedDemo || demoState) return { seededAreas, demoLoaded: false };
        const current = all();
        if (hasUserData(current)) {
          demoState = 'skipped';
          return { seededAreas, demoLoaded: false };
        }
        replaceAll(withDemo(current, createDemoData()));
        demoState = 'active';
        return { seededAreas, demoLoaded: true };
      }),
    getDemoStatus: () => run('Check the example data', () => ({ active: demoState === 'active' })),
    clearDemoData: () =>
      run('Remove the example data', () => {
        if (demoState !== 'active') return { removed: 0 };
        const { data, removed } = withoutDemo(all(), createDemoData());
        replaceAll(data);
        demoState = 'cleared';
        return { removed };
      }),
    requestPersistentStorage: async () => false,
    getStorageEstimate: async () => ({ usage: null, quota: null, persisted: null }),

    listAreas: () => run('List areas', () => ops.sortAreas([...areas.values()])),
    createArea: (input) =>
      run('Create area', () => {
        const area = ops.buildArea(input, [...areas.values()]);
        areas.set(area.id, area);
        return area;
      }),
    updateArea: (id, patch) =>
      run('Update area', () => {
        const area = ops.patchArea(findArea(id), patch);
        areas.set(id, area);
        return area;
      }),
    deleteArea: (id) =>
      run('Delete area', () => {
        ops.assertAreaEmpty(findArea(id), [...goals.values()].filter((g) => g.areaId === id).length);
        areas.delete(id);
      }),

    listGoals: ({ areaId, status } = {}) =>
      run('List goals', () => ops.sortGoals([...goals.values()].filter((g) => (!areaId || g.areaId === areaId) && (!status || g.status === status)))),
    getGoal: (id) => run('Get goal', () => findGoal(id)),
    createGoal: (input) =>
      run('Create goal', () => {
        const goal = ops.buildGoal(input);
        findArea(goal.areaId);
        return saveGoal(goal);
      }),
    updateGoal: (id, patch) =>
      run('Update goal', () => {
        const goal = ops.patchGoal(findGoal(id), patch);
        findArea(goal.areaId);
        assertLinksAllowed(goal);
        return saveGoal(goal);
      }),
    archiveGoal: (id) => run('Archive goal', () => saveGoal(ops.patchGoal(findGoal(id), { status: 'archived' }))),
    deleteGoal: (id) =>
      run('Delete goal', () => {
        findGoal(id);
        entriesOf(id).forEach((e) => entries.delete(e.id));
        goals.delete(id);
        const now = new Date().toISOString();
        for (const c of cards.values()) {
          if (c.goalId !== id) continue;
          const { goalId: _gone, ...rest } = c;
          cards.set(c.id, { ...rest, updatedAt: now });
        }
        for (const p of plans.values()) {
          if (p.goalId !== id) continue;
          const { goalId: _gone, ...rest } = p;
          plans.set(p.id, { ...rest, updatedAt: now });
        }
        for (const bk of books.values()) {
          if (bk.goalId !== id) continue;
          const { goalId: _gone, ...rest } = bk;
          books.set(bk.id, { ...rest, updatedAt: now });
        }
        settings = content.patchSettings(settings, {
          ...(settings.contentGoalId === id ? { contentGoalId: null } : {}),
          ...(settings.readingGoalId === id ? { readingGoalId: null } : {}),
        });
      }),

    logProgress: (goalId, input) => run('Log progress', () => saveEntry(ops.buildEntry(findGoal(goalId), input, entriesOf(goalId)))),
    updateEntry: (entryId, patch) => run('Update entry', () => saveEntry(ops.patchEntry(requireManualEntry(findEntry(entryId)), patch))),
    deleteEntry: (entryId) =>
      run('Delete entry', () => {
        requireManualEntry(findEntry(entryId));
        entries.delete(entryId);
      }),
    listEntries: (goalId, range = {}) =>
      run('List entries', () => {
        const { from, to } = entryRangeSchema.parse(range);
        ops.requireEntryGoal(findGoal(goalId));
        return ops.sortEntries(entriesOf(goalId).filter((e) => (!from || e.date >= from) && (!to || e.date <= to)));
      }),

    checkIn: (goalId, date) => run('Check in', () => saveEntry(ops.buildCheckIn(findGoal(goalId), date, entriesOf(goalId)))),
    undoCheckIn: (goalId, date) =>
      run('Undo check-in', () => {
        ops.requireHabit(findGoal(goalId));
        const entry = ops.requireFound(entriesOf(goalId).find((e) => e.date === date), 'Check-in', `${goalId} on ${date}`);
        entries.delete(requireManualEntry(entry).id);
      }),

    addMilestone: (goalId, input) => editMilestones('Add milestone', goalId, (g) => ops.addMilestoneTo(g, input)),
    updateMilestone: (goalId, id, patch) => editMilestones('Update milestone', goalId, (g) => ops.patchMilestone(g, id, patch)),
    toggleMilestone: (goalId, id) => editMilestones('Toggle milestone', goalId, (g) => ops.toggleMilestoneIn(g, id)),
    reorderMilestones: (goalId, ids) => editMilestones('Reorder milestones', goalId, (g) => ops.reorderMilestonesIn(g, ids)),
    removeMilestone: (goalId, id) => editMilestones('Remove milestone', goalId, (g) => ops.removeMilestoneFrom(g, id)),

    getGoalProgress: (goalId, date) => run('Get progress', () => buildGoalProgress(findGoal(goalId), entriesOf(goalId), date)),
    getAreaSummary: (areaId, date) => run('Get area summary', () => buildAreaSummary(findArea(areaId), all().goals, all().entries, date)),
    getDashboard: (date) => run('Get dashboard', () => buildDashboard(all(), date)),
    getGoalTrend: (goalId) => run('Get trend', () => computeTrend(findGoal(goalId), entriesOf(goalId))),

    getMandala: () => run('Get mandala chart', () => mandala),
    updateMandala: (patch) => run('Update mandala chart', () => (mandala = patchMandala(mandala, patch))),
    updateMandalaPillar: (index, patch) => run('Update mandala chart', () => (mandala = patchMandalaPillar(mandala, index, patch))),
    clearMandala: () =>
      run('Clear mandala chart', () => {
        mandala = null;
      }),

    listContent: (filter = {}) =>
      run('List content', () => {
        const { stage } = contentFilterSchema.parse(filter);
        return content.sortContent([...cards.values()].filter((c) => !stage || c.stage === stage));
      }),
    getContent: (id) => run('Get content', () => findContent(id)),
    createContent: (input) =>
      run('Create content', () => {
        const item = content.buildContent(input, settings, [...cards.values()]);
        if (item.goalId) requireLinkable(findGoal(item.goalId));
        cards.set(item.id, item);
        return item;
      }),
    updateContent: (id, patch) =>
      run('Update content', () => {
        const item = content.patchContent(findContent(id), patch);
        if (item.goalId) requireLinkable(findGoal(item.goalId));
        const sync = syncPlan(item);
        cards.set(id, item);
        applySync(sync);
        return item;
      }),
    moveContent: (id, stage, options) =>
      run('Move content', () => {
        const changed = content.moveContentIn([...cards.values()], id, contentStageSchema.parse(stage), options);
        const moved = changed.find((c) => c.id === id)!;
        const sync = syncPlan(moved);
        changed.forEach((c) => cards.set(c.id, c));
        applySync(sync);
        return moved;
      }),
    deleteContent: (id) =>
      run('Delete content', () => {
        const item = findContent(id);
        entries.delete(sourcedEntryId({ type: 'content', id }));
        cards.delete(id);
        const now = new Date().toISOString();
        for (const p of plans.values()) {
          if (p.contentId !== id) continue;
          const { contentId: _gone, ...rest } = p;
          plans.set(p.id, { ...rest, updatedAt: now });
        }
        content.closeGap([...cards.values()], item).forEach((c) => cards.set(c.id, c));
      }),
    listContentTopics: () => run('List topics', () => content.contentTopics([...cards.values()])),

    captureThought: (text) =>
      run('Capture', () => {
        const item = content.buildInboxItem(text);
        inbox.set(item.id, item);
        return item;
      }),
    listInbox: () => run('List inbox', () => content.sortInbox([...inbox.values()])),
    deleteInboxItem: (id) =>
      run('Delete inbox item', () => {
        ops.requireFound(inbox.get(id), 'Inbox item', id);
        inbox.delete(id);
      }),
    inboxToContent: (id, input = {}) =>
      run('Turn into content', () => {
        const thought = ops.requireFound(inbox.get(id), 'Inbox item', id);
        const item = content.buildContent(content.contentFromThought(thought, input), settings, [...cards.values()]);
        if (item.goalId) requireLinkable(findGoal(item.goalId));
        cards.set(item.id, item);
        inbox.delete(id);
        return item;
      }),

    listPlans: (start, end) => run('List plans', () => cal.expandPlans([...plans.values()], [...planStates.values()], start, end)),
    getPlan: (id) => run('Get plan', () => findPlan(id)),
    createPlan: (input) =>
      run('Create plan', () => {
        const plan = cal.buildPlan(input);
        checkPlanLinks(plan);
        plans.set(plan.id, plan);
        return plan;
      }),
    updatePlan: (id, patch) =>
      run('Update plan', () => {
        const plan = cal.patchPlan(findPlan(id), patch);
        checkPlanLinks(plan);
        const states = statesOf(id);
        const dropped = new Set(cal.droppedStates(plan, states).map((s) => s.id));
        const syncs = states.filter((s) => !dropped.has(s.id)).map((s) => planSync(planSource(s), planWant(plan, s)));
        for (const s of states.filter((x) => dropped.has(x.id))) {
          entries.delete(sourcedEntryId(planSource(s)));
          planStates.delete(s.id);
        }
        syncs.forEach(applySync);
        plans.set(id, plan);
        return plan;
      }),
    deletePlan: (id) =>
      run('Delete plan', () => {
        findPlan(id);
        for (const s of statesOf(id)) {
          entries.delete(sourcedEntryId(planSource(s)));
          planStates.delete(s.id);
        }
        plans.delete(id);
      }),
    togglePlanDone: (planId, date) =>
      run('Tick plan', () => {
        const plan = findPlan(planId);
        const state = cal.toggleDone(plan, date, planStates.get(cal.planStateId(planId, date)));
        applySync(planSync(planSource(state), planWant(plan, state)));
        saveState(state);
        return occurrence(plan, date);
      }),
    setPlanSkipped: (planId, date, skipped) =>
      run('Skip plan', () => {
        const plan = findPlan(planId);
        const state = cal.setSkipped(plan, date, planStates.get(cal.planStateId(planId, date)), skipped);
        applySync(planSync(planSource(state), planWant(plan, state)));
        saveState(state);
        return occurrence(plan, date);
      }),

    getToday: (date) => run('Get today', () => buildToday(all(), date ?? today())),
    listMovements: () => run('List movements', () => sortMovements([...movements.values()])),
    createMovement: (input) =>
      run('Create movement', () => {
        const item = buildMovement(input, settings);
        movements.set(item.id, item);
        return item;
      }),
    updateMovement: (id, patch) =>
      run('Update movement', () => {
        const item = patchMovement(ops.requireFound(movements.get(id), 'Movement', id), patch);
        movements.set(item.id, item);
        return item;
      }),
    deleteMovement: (id) =>
      run('Delete movement', () => {
        ops.requireFound(movements.get(id), 'Movement', id);
        movements.delete(id);
      }),
    listResearch: () => run('List research', () => sortResearch([...research.values()])),
    createResearch: (input) =>
      run('Create research', () => {
        const item = buildResearch(input, settings);
        research.set(item.id, item);
        return item;
      }),
    updateResearch: (id, patch) =>
      run('Update research', () => {
        const item = patchResearch(ops.requireFound(research.get(id), 'Research', id), patch);
        research.set(item.id, item);
        return item;
      }),
    deleteResearch: (id) =>
      run('Delete research', () => {
        ops.requireFound(research.get(id), 'Research', id);
        research.delete(id);
      }),
    listTasks: (date) => run('List tasks', () => tasksOn([...tasks.values()], date ?? today())),
    createTask: (input) =>
      run('Create task', () => {
        const task = buildTask(input);
        tasks.set(task.id, task);
        return task;
      }),
    updateTask: (id, patch) =>
      run('Update task', () => {
        const task = patchTask(ops.requireFound(tasks.get(id), 'Task', id), patch);
        tasks.set(id, task);
        return task;
      }),
    toggleTask: (id, date) =>
      run('Tick task', () => {
        const task = toggleTask(ops.requireFound(tasks.get(id), 'Task', id), date ?? today());
        tasks.set(id, task);
        return task;
      }),
    deleteTask: (id) =>
      run('Delete task', () => {
        ops.requireFound(tasks.get(id), 'Task', id);
        tasks.delete(id);
      }),
    getPriorities: (date) => run('Get priorities', () => readPriorities(date)),
    setPriority: (date, slot, text) =>
      run('Set priority', () => {
        const day = cal.setPrioritySlot(readPriorities(date), slot, text);
        priorities.set(date, day);
        return day;
      }),
    togglePriority: (date, slot) =>
      run('Tick priority', () => {
        const day = cal.togglePrioritySlot(readPriorities(date), slot);
        priorities.set(date, day);
        return day;
      }),
    inboxToPlan: (id, { date, time, type }) =>
      run('Turn into plan', () => {
        const thought = ops.requireFound(inbox.get(id), 'Inbox item', id);
        const plan = cal.buildPlan(cal.planFromThought(thought, { date, ...(time ? { time } : {}), ...(type ? { type } : {}) }));
        plans.set(plan.id, plan);
        inbox.delete(id);
        return plan;
      }),
    inboxToPriority: (id, date) =>
      run('Turn into priority', () => {
        const thought = ops.requireFound(inbox.get(id), 'Inbox item', id);
        const current = readPriorities(date);
        const day = cal.setPrioritySlot(current, cal.firstFreeSlot(current), cal.priorityFromThought(thought));
        priorities.set(date, day);
        inbox.delete(id);
        return day;
      }),

    listBooks: (filter = {}) =>
      run('List books', () => {
        const { status } = bookFilterSchema.parse(filter);
        return shelf.sortBooks([...books.values()].filter((bk) => !status || bk.status === status));
      }),
    getBook: (id) => run('Get book', () => findBook(id)),
    createBook: (input) => run('Add book', () => saveBook(shelf.buildBook(input, settings))),
    updateBook: (id, patch) => run('Update book', () => saveBook(shelf.patchBook(findBook(id), patch))),
    setBookStatus: (id, status, options = {}) => run('Move book', () => saveBook(shelf.setStatus(findBook(id), status, options.date))),
    deleteBook: (id) =>
      run('Delete book', () => {
        findBook(id);
        entries.delete(sourcedEntryId({ type: 'book', id }));
        books.delete(id);
      }),

    getSettings: () => run('Get settings', () => settings),
    updateSettings: (patch) =>
      run('Update settings', () => {
        const next = content.patchSettings(settings, patch);
        if (next.contentGoalId) requireLinkable(findGoal(next.contentGoalId));
        if (next.readingGoalId) requireLinkable(findGoal(next.readingGoalId));
        return (settings = next);
      }),

    exportData: () => run('Export data', () => buildBackup(all())),
    importData: (file, options) =>
      run('Import data', () => {
        const mode = importModeSchema.parse(options?.mode);
        const { data: next, result } = planImport(parseBackup(file).data, all(), mode);
        replaceAll(next);
        return result;
      }),
  };
}
