import type { GoalsBackend } from '../api';
import { buildBackup, parseBackup, planImport } from '../core/backup';
import { SEED_AREAS } from '../core/constants';
import * as content from '../core/content';
import * as ops from '../core/goals';
import { contentWant, isLinkable, requireLinkable, requireManualEntry, sourcedEntryId, syncSourcedEntry } from '../core/links';
import { patchMandala, patchMandalaPillar } from '../core/mandala';
import { buildAreaSummary, buildDashboard, buildGoalProgress, computeTrend } from '../core/progress';
import type { AppSettings, BackupData, ContentItem, Goal, Mandala, MilestoneGoal, ProgressEntry } from '../core/types';
import { DataError, guard } from '../core/utils/errors';
import { contentFilterSchema, contentStageSchema, entryRangeSchema, importModeSchema } from '../core/validation';
import { getStorageEstimate, GoalsDB, requestPersistentStorage } from './database';

/**
 * GoalsBackend on IndexedDB. The rules live in core/; this file only loads, saves and keeps every
 * read-then-write inside one transaction, so that a failure or a second tab cannot leave
 * half-applied changes.
 */
export function createDexieBackend(db: GoalsDB = new GoalsDB()): GoalsBackend {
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
    };
  };

  const tables = [db.areas, db.goals, db.entries, db.meta, db.content, db.inbox];
  const read = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('r', tables, fn));
  const write = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('rw', tables, fn));

  /** Keeps a card's +1 in line with its stage, goal and date (core/links). */
  const syncContent = async (item: ContentItem) => {
    const want = contentWant(item);
    const source = { type: 'content' as const, id: item.id };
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
  const saveContent = async (item: ContentItem) => {
    await db.content.put(item);
    await syncContent(item);
    return item;
  };
  /** A goal that sources count toward must stay linkable. */
  const assertLinksAllowed = async (goal: Goal) => {
    if (isLinkable(goal)) return;
    const linked = (await db.content.where('goalId').equals(goal.id).count()) + ((await readSettings()).contentGoalId === goal.id ? 1 : 0);
    if (linked) throw new DataError('CONFLICT', `"${goal.title}" has content cards counting toward it, so it must stay a numeric goal that adds up. Unlink them first`);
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
        // The flag, not an empty table, decides: areas the user deleted must not come back.
        if (await db.meta.get('areasSeeded')) return { seededAreas: 0 };
        await db.areas.bulkPut([...SEED_AREAS]);
        await db.meta.put({ key: 'areasSeeded', value: true });
        return { seededAreas: SEED_AREAS.length };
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
        const settings = await readSettings();
        if (settings.contentGoalId === id) await db.meta.put({ key: 'settings', value: content.patchSettings(settings, { contentGoalId: null }) });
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

    getSettings: () => read('Get settings', readSettings),
    updateSettings: (patch) =>
      write('Update settings', async () => {
        const settings = content.patchSettings(await readSettings(), patch);
        if (settings.contentGoalId) requireLinkable(await findGoal(settings.contentGoalId));
        await db.meta.put({ key: 'settings', value: settings });
        return settings;
      }),

    exportData: () => read('Export data', async () => buildBackup(await readAll())),
    importData: (file, options) =>
      guard('Import data', async () => {
        const mode = importModeSchema.parse(options?.mode);
        const { data } = parseBackup(file);
        return write('Import data', async () => {
          const { data: next, result } = planImport(data, await readAll(), mode);
          // The plan is the complete data: rewrite everything (one transaction, so all or nothing).
          await Promise.all([db.areas.clear(), db.goals.clear(), db.entries.clear(), db.content.clear(), db.inbox.clear(), db.meta.delete('mandala')]);
          await db.areas.bulkPut(next.areas);
          await db.goals.bulkPut(next.goals);
          await db.entries.bulkPut(next.entries);
          await db.content.bulkPut(next.content ?? []);
          await db.inbox.bulkPut(next.inbox ?? []);
          await db.meta.put({ key: 'settings', value: next.settings ?? {} });
          if (next.mandala) await saveMandala(next.mandala);
          return result;
        });
      }),
  };
}
