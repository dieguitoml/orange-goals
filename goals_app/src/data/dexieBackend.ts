import type { GoalsBackend } from '../api';
import { buildBackup, parseBackup, planImport } from '../core/backup';
import { SEED_AREAS } from '../core/constants';
import * as ops from '../core/goals';
import { patchMandala, patchMandalaPillar } from '../core/mandala';
import { buildAreaSummary, buildDashboard, buildGoalProgress, computeTrend } from '../core/progress';
import type { BackupData, Goal, Mandala, MilestoneGoal, ProgressEntry } from '../core/types';
import { guard } from '../core/utils/errors';
import { entryRangeSchema, importModeSchema } from '../core/validation';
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
  const readAll = async (): Promise<BackupData> => {
    const mandala = await readMandala();
    return {
      areas: await db.areas.toArray(),
      goals: await db.goals.toArray(),
      entries: await db.entries.toArray(),
      ...(mandala ? { mandala } : {}),
    };
  };

  const read = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('r', [db.areas, db.goals, db.entries, db.meta], fn));
  const write = <T>(context: string, fn: () => Promise<T>) => guard(context, () => db.transaction('rw', [db.areas, db.goals, db.entries, db.meta], fn));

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
        return saveGoal(goal);
      }),
    archiveGoal: (id) => write('Archive goal', async () => saveGoal(ops.patchGoal(await findGoal(id), { status: 'archived' }))),
    deleteGoal: (id) =>
      write('Delete goal', async () => {
        await findGoal(id);
        await db.entries.where('goalId').equals(id).delete();
        await db.goals.delete(id);
      }),

    logProgress: (goalId, input) =>
      write('Log progress', async () => saveEntry(ops.buildEntry(await findGoal(goalId), input, await entriesOf(goalId)))),
    updateEntry: (entryId, patch) => write('Update entry', async () => saveEntry(ops.patchEntry(await findEntry(entryId), patch))),
    deleteEntry: (entryId) =>
      write('Delete entry', async () => {
        await findEntry(entryId);
        await db.entries.delete(entryId);
      }),
    listEntries: (goalId, range = {}) =>
      read('List entries', async () => {
        const { from = '', to = '\uffff' } = entryRangeSchema.parse(range);
        ops.requireNumeric(await findGoal(goalId));
        if (from > to) return [];
        return ops.sortEntries(await db.entries.where('[goalId+date]').between([goalId, from], [goalId, to], true, true).toArray());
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

    exportData: () => read('Export data', async () => buildBackup(await readAll())),
    importData: (file, options) =>
      guard('Import data', async () => {
        const mode = importModeSchema.parse(options?.mode);
        const { data } = parseBackup(file);
        return write('Import data', async () => {
          const plan = planImport(data, await readAll(), mode);
          if (mode === 'replace') await Promise.all([db.areas.clear(), db.goals.clear(), db.entries.clear(), db.meta.delete('mandala')]);
          await db.areas.bulkPut(plan.write.areas);
          await db.goals.bulkPut(plan.write.goals);
          await db.entries.bulkPut(plan.write.entries);
          if (plan.write.mandala) await saveMandala(plan.write.mandala);
          return plan.result;
        });
      }),
  };
}
