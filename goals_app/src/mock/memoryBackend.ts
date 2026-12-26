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
  const cards = new Map(initial?.content?.map((c) => [c.id, c]));
  const inbox = new Map(initial?.inbox?.map((i) => [i.id, i]));
  let settings: AppSettings = initial?.settings ?? {};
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
  });

  /** Validates first, then applies: a failing call changes nothing. */
  const syncPlan = (item: ContentItem) => {
    const want = contentWant(item);
    const source = { type: 'content' as const, id: item.id };
    return syncSourcedEntry(source, want, want ? goals.get(want.goalId) : undefined, entries.get(sourcedEntryId(source)), want ? entriesOf(want.goalId) : []);
  };
  const applySync = ({ put, remove }: ReturnType<typeof syncPlan>) => {
    if (remove) entries.delete(remove);
    if (put) entries.set(put.id, put);
  };
  const assertLinksAllowed = (goal: Goal) => {
    if (isLinkable(goal)) return;
    const linked = [...cards.values()].filter((c) => c.goalId === goal.id).length + (settings.contentGoalId === goal.id ? 1 : 0);
    if (linked) throw new DataError('CONFLICT', `"${goal.title}" has content cards counting toward it, so it must stay a numeric goal that adds up. Unlink them first`);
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
        if (settings.contentGoalId === id) settings = content.patchSettings(settings, { contentGoalId: null });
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

    getSettings: () => run('Get settings', () => settings),
    updateSettings: (patch) =>
      run('Update settings', () => {
        const next = content.patchSettings(settings, patch);
        if (next.contentGoalId) requireLinkable(findGoal(next.contentGoalId));
        return (settings = next);
      }),

    exportData: () => run('Export data', () => buildBackup(all())),
    importData: (file, options) =>
      run('Import data', () => {
        const mode = importModeSchema.parse(options?.mode);
        const { data: next, result } = planImport(parseBackup(file).data, all(), mode);
        [areas, goals, entries, cards, inbox].forEach((table) => table.clear());
        next.areas.forEach((a) => areas.set(a.id, a));
        next.goals.forEach((g) => goals.set(g.id, g));
        next.entries.forEach((e) => entries.set(e.id, e));
        next.content?.forEach((c) => cards.set(c.id, c));
        next.inbox?.forEach((i) => inbox.set(i.id, i));
        settings = next.settings ?? {};
        mandala = next.mandala ?? null;
        return result;
      }),
  };
}
