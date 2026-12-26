import type { GoalsBackend } from '../api';
import { buildBackup, parseBackup, planImport } from '../core/backup';
import { SEED_AREAS } from '../core/constants';
import * as ops from '../core/goals';
import { patchMandala, patchMandalaPillar } from '../core/mandala';
import { buildAreaSummary, buildDashboard, buildGoalProgress, computeTrend } from '../core/progress';
import type { BackupData, Goal, Mandala, MilestoneGoal, ProgressEntry } from '../core/types';
import { guard } from '../core/utils/errors';
import { entryRangeSchema, importModeSchema } from '../core/validation';
import { createDemoData } from './demoData';

/**
 * In-memory GoalsBackend for UI development and tests. It starts with demo goals unless other
 * data is given (`null` = a first start with nothing in it), and forgets everything on reload.
 */
export function createMemoryBackend(initial: BackupData | null = createDemoData()): GoalsBackend {
  const areas = new Map(initial?.areas.map((a) => [a.id, a]));
  const goals = new Map(initial?.goals.map((g) => [g.id, g]));
  const entries = new Map(initial?.entries.map((e) => [e.id, e]));
  let mandala: Mandala | null = initial?.mandala ?? null;
  let seeded = initial !== null;

  const findArea = (id: string) => ops.requireFound(areas.get(id), 'Area', id);
  const findGoal = (id: string) => ops.requireFound(goals.get(id), 'Goal', id);
  const findEntry = (id: string) => ops.requireFound(entries.get(id), 'Entry', id);
  const entriesOf = (goalId: string) => [...entries.values()].filter((e) => e.goalId === goalId);
  const all = (): BackupData => ({ areas: [...areas.values()], goals: [...goals.values()], entries: [...entries.values()], ...(mandala ? { mandala } : {}) });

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
        if (seeded) return { seededAreas: 0 };
        seeded = true;
        SEED_AREAS.forEach((a) => areas.set(a.id, a));
        return { seededAreas: SEED_AREAS.length };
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
        return saveGoal(goal);
      }),
    archiveGoal: (id) => run('Archive goal', () => saveGoal(ops.patchGoal(findGoal(id), { status: 'archived' }))),
    deleteGoal: (id) =>
      run('Delete goal', () => {
        findGoal(id);
        entriesOf(id).forEach((e) => entries.delete(e.id));
        goals.delete(id);
      }),

    logProgress: (goalId, input) => run('Log progress', () => saveEntry(ops.buildEntry(findGoal(goalId), input, entriesOf(goalId)))),
    updateEntry: (entryId, patch) => run('Update entry', () => saveEntry(ops.patchEntry(findEntry(entryId), patch))),
    deleteEntry: (entryId) =>
      run('Delete entry', () => {
        findEntry(entryId);
        entries.delete(entryId);
      }),
    listEntries: (goalId, range = {}) =>
      run('List entries', () => {
        const { from, to } = entryRangeSchema.parse(range);
        ops.requireNumeric(findGoal(goalId));
        return ops.sortEntries(entriesOf(goalId).filter((e) => (!from || e.date >= from) && (!to || e.date <= to)));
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

    exportData: () => run('Export data', () => buildBackup(all())),
    importData: (file, options) =>
      run('Import data', () => {
        const mode = importModeSchema.parse(options?.mode);
        const plan = planImport(parseBackup(file).data, all(), mode);
        if (mode === 'replace') {
          [areas, goals, entries].forEach((table) => table.clear());
          mandala = null;
        }
        plan.write.areas.forEach((a) => areas.set(a.id, a));
        plan.write.goals.forEach((g) => goals.set(g.id, g));
        plan.write.entries.forEach((e) => entries.set(e.id, e));
        mandala = plan.write.mandala ?? mandala;
        return plan.result;
      }),
  };
}
