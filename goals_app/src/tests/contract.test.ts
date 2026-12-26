import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import type { GoalInput, MilestoneGoal, NumericGoalInput } from '../core/types';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`contract_${dbCount++}`))],
  ['memory', () => createMemoryBackend(null)],
];

const RUN: NumericGoalInput = {
  kind: 'numeric',
  areaId: 'area_health',
  title: 'Run 500 km',
  unit: 'km',
  targetValue: 500,
  aggregation: 'sum',
  startDate: '2027-01-01',
};
const SPANISH: GoalInput = {
  kind: 'milestone',
  areaId: 'area_learning',
  title: 'Spanish B2',
  startDate: '2027-01-01',
  milestones: [{ title: 'Course' }, { title: 'Mock exam', dueDate: '2027-07-10' }, { title: 'Exam', dueDate: '2027-11-20' }],
};

/** Same suite for both backends, so that the mock cannot drift from the real one. */
describe.each(implementations)('GoalsBackend contract: %s', (_name, create) => {
  let b: GoalsBackend;
  const setNow = (iso: string) => vi.setSystemTime(new Date(iso));
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });
  const createSpanish = async () => (await b.createGoal(SPANISH)) as MilestoneGoal;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setNow('2027-07-02T12:00:00');
    b = create();
    await b.initializeApp();
  });
  afterEach(() => vi.useRealTimers());

  describe('startup and areas', () => {
    it('seeds once and does not bring back deleted areas', async () => {
      expect((await b.listAreas()).map((a) => a.name)).toEqual(['Salud', 'Marca personal', 'Dinero', 'Aprender', 'Amor y amigas', 'Disfrutar']);
      await b.deleteArea('area_fun');
      expect(await b.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
      expect(await b.listAreas()).toHaveLength(5);
    });

    it('seeds once when started twice at the same time', async () => {
      const fresh = create();
      const results = await Promise.all([fresh.initializeApp(), fresh.initializeApp()]);
      expect(results.map((r) => r.seededAreas).sort()).toEqual([0, 6]);
    });

    it('creates at the end, updates and validates', async () => {
      const area = await b.createArea({ name: ' Travel ', emoji: '✈️', color: '#112233' });
      expect(area).toMatchObject({ name: 'Travel', order: 6 });
      expect(await b.updateArea(area.id, { name: 'Trips', order: 0 })).toEqual({ ...area, name: 'Trips', order: 0 });
      await expect(b.createArea({ name: '', emoji: 'x', color: '#112233' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateArea(area.id, { color: 'red' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateArea('nope', { name: 'x' })).rejects.toEqual(code('NOT_FOUND'));
    });

    it('refuses to delete an area with goals, even archived ones', async () => {
      const goal = await b.createGoal(RUN);
      await b.archiveGoal(goal.id);
      await expect(b.deleteArea('area_health')).rejects.toEqual(code('CONFLICT'));
      await b.deleteGoal(goal.id);
      await b.deleteArea('area_health');
      await expect(b.deleteArea('area_health')).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('goals', () => {
    it('applies defaults', async () => {
      const { startDate: _, ...input } = RUN;
      const goal = await b.createGoal(input);
      expect(goal).toMatchObject({ startDate: '2027-07-02', deadline: '2027-12-31', status: 'active', startValue: 0 });
      expect(await b.getGoal(goal.id)).toEqual(goal);
      expect(await b.createGoal({ ...input, startDate: '2028-02-01' })).toMatchObject({ deadline: '2028-12-31' });
    });

    it.each([
      ['deadline before start', { ...RUN, deadline: '2026-12-31' }],
      ['impossible date', { ...RUN, deadline: '2027-02-30' }],
      ['target equal to start', { ...RUN, startValue: 500 }],
      ['falling target with sum', { ...RUN, startValue: 600 }],
      ['not a number', { ...RUN, targetValue: Number.NaN }],
      ['blank title', { ...RUN, title: '  ' }],
      ['unknown field', { ...RUN, target: 3 }],
      ['unknown kind', { ...RUN, kind: 'habit' }],
    ])('rejects: %s', async (_case, input) => {
      await expect(b.createGoal(input as GoalInput)).rejects.toEqual(code('VALIDATION'));
      expect(await b.listGoals()).toEqual([]);
    });

    it('rejects an unknown area on create and update', async () => {
      await expect(b.createGoal({ ...RUN, areaId: 'nope' })).rejects.toEqual(code('NOT_FOUND'));
      const goal = await b.createGoal(RUN);
      await expect(b.updateGoal(goal.id, { areaId: 'nope' })).rejects.toEqual(code('NOT_FOUND'));
      expect(await b.getGoal(goal.id)).toEqual(goal);
    });

    it('patches: undefined keeps, null clears, and the result is validated as a whole', async () => {
      const goal = await b.createGoal({ ...RUN, why: 'Energy' });
      setNow('2027-07-03T12:00:00');
      const updated = await b.updateGoal(goal.id, { title: 'Run far', why: undefined });
      expect(updated).toMatchObject({ title: 'Run far', why: 'Energy' });
      expect(updated.updatedAt > goal.updatedAt).toBe(true);
      expect(await b.updateGoal(goal.id, { why: null })).not.toHaveProperty('why');
      await expect(b.updateGoal(goal.id, { startDate: '2028-01-01' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateGoal(goal.id, { kind: 'milestone' } as never)).rejects.toEqual(code('VALIDATION'));
      const spanish = await createSpanish();
      await expect(b.updateGoal(spanish.id, { unit: 'km' })).rejects.toEqual(code('VALIDATION'));
    });

    it('filters by area and status, sorted by deadline', async () => {
      const run = await b.createGoal(RUN);
      const spanish = await b.createGoal({ ...SPANISH, deadline: '2027-12-01' });
      expect((await b.listGoals()).map((g) => g.id)).toEqual([spanish.id, run.id]);
      expect((await b.listGoals({ areaId: 'area_health' })).map((g) => g.id)).toEqual([run.id]);
      await b.archiveGoal(run.id);
      expect((await b.listGoals({ status: 'archived' })).map((g) => g.id)).toEqual([run.id]);
      expect((await b.listGoals({ status: 'active' })).map((g) => g.id)).toEqual([spanish.id]);
    });

    it('deletes a goal together with its entries', async () => {
      const goal = await b.createGoal(RUN);
      await b.logProgress(goal.id, { value: 5 });
      await b.deleteGoal(goal.id);
      expect((await b.exportData()).data).toMatchObject({ goals: [], entries: [] });
      await expect(b.getGoal(goal.id)).rejects.toEqual(code('NOT_FOUND'));
      await expect(b.deleteGoal(goal.id)).rejects.toEqual(code('NOT_FOUND'));
    });

    it('returns copies, not the stored objects', async () => {
      const goal = await createSpanish();
      goal.milestones[0]!.title = 'changed by the UI';
      expect(((await b.getGoal(goal.id)) as MilestoneGoal).milestones[0]!.title).toBe('Course');
    });
  });

  describe('numeric progress', () => {
    it('sums increments', async () => {
      const { id } = await b.createGoal({ ...RUN, startValue: 10, targetValue: 110 });
      await b.logProgress(id, { value: 30, date: '2027-03-01' });
      await b.logProgress(id, { value: 20 });
      expect(await b.getGoalProgress(id)).toMatchObject({ current: 60, percent: 50, remaining: 50, pace: 'onTrack' });
    });

    it('is not fooled by binary fractions', async () => {
      const { id } = await b.createGoal({ ...RUN, targetValue: 1 });
      for (let i = 0; i < 10; i++) await b.logProgress(id, { value: 0.1 });
      expect(await b.getGoalProgress(id)).toMatchObject({ current: 1, percent: 100, remaining: 0, pace: 'done' });
    });

    it('takes the reading with the latest date, then the last one logged that day', async () => {
      const { id } = await b.createGoal({ ...RUN, title: 'Weight', unit: 'kg', startValue: 70, targetValue: 60, aggregation: 'latest' });
      expect(await b.getGoalProgress(id)).toMatchObject({ current: 70, percent: 0, remaining: 10 });
      await b.logProgress(id, { value: 68, date: '2027-06-20' });
      await b.logProgress(id, { value: 65, date: '2027-06-20' }); // same millisecond
      await b.logProgress(id, { value: 69, date: '2027-02-01' }); // backfilled
      expect(await b.getGoalProgress(id)).toMatchObject({ current: 65, percent: 50, remaining: 5 });
      await b.logProgress(id, { value: 72 });
      expect(await b.getGoalProgress(id)).toMatchObject({ current: 72, percent: 0, remaining: 12 });
    });

    it('lists by inclusive range in chronological order', async () => {
      const { id } = await b.createGoal(RUN);
      const other = await b.createGoal(RUN);
      for (const date of ['2027-03-01', '2027-01-01', '2027-02-01']) await b.logProgress(id, { value: 1, date });
      await b.logProgress(other.id, { value: 1, date: '2027-02-01' });
      const dates = async (range?: object) => (await b.listEntries(id, range)).map((e) => e.date);
      expect(await dates()).toEqual(['2027-01-01', '2027-02-01', '2027-03-01']);
      expect(await dates({ from: '2027-02-01' })).toEqual(['2027-02-01', '2027-03-01']);
      expect(await dates({ from: '2027-01-01', to: '2027-02-01' })).toEqual(['2027-01-01', '2027-02-01']);
      expect(await dates({ from: '2027-03-01', to: '2027-01-01' })).toEqual([]);
      await expect(dates({ from: 'yesterday' })).rejects.toEqual(code('VALIDATION'));
    });

    it('edits and deletes entries', async () => {
      const { id } = await b.createGoal(RUN);
      const entry = await b.logProgress(id, { value: 5, note: 'Park' });
      expect(await b.updateEntry(entry.id, { value: 7, date: '2027-07-01', note: null })).toEqual({
        id: entry.id,
        goalId: id,
        value: 7,
        date: '2027-07-01',
        loggedAt: entry.loggedAt,
      });
      await expect(b.updateEntry(entry.id, { date: '2027-07-03' })).rejects.toEqual(code('VALIDATION'));
      await b.deleteEntry(entry.id);
      expect(await b.listEntries(id)).toEqual([]);
      await expect(b.deleteEntry(entry.id)).rejects.toEqual(code('NOT_FOUND'));
      await expect(b.updateEntry(entry.id, { value: 1 })).rejects.toEqual(code('NOT_FOUND'));
    });

    it('rejects future dates, bad values, unknown goals and milestone goals', async () => {
      const { id } = await b.createGoal(RUN);
      const spanish = await createSpanish();
      await expect(b.logProgress(id, { value: 1, date: '2027-07-03' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.logProgress(id, { value: Infinity })).rejects.toEqual(code('VALIDATION'));
      await expect(b.logProgress('nope', { value: 1 })).rejects.toEqual(code('NOT_FOUND'));
      await expect(b.logProgress(spanish.id, { value: 1 })).rejects.toEqual(code('VALIDATION'));
      await expect(b.listEntries(spanish.id)).rejects.toEqual(code('VALIDATION'));
    });
  });

  describe('milestones', () => {
    it('toggles on and off', async () => {
      const goal = await createSpanish();
      const id = goal.milestones[0]!.id;
      const done = await b.toggleMilestone(goal.id, id);
      expect(done.milestones[0]!.doneAt).toBe(new Date().toISOString());
      expect(await b.getGoalProgress(goal.id)).toMatchObject({ current: 1, remaining: 2, percent: expect.closeTo(100 / 3) });
      expect((await b.toggleMilestone(goal.id, id)).milestones[0]).not.toHaveProperty('doneAt');
    });

    it('adds, edits, reorders and removes, keeping the order contiguous', async () => {
      const goal = await createSpanish();
      const [course, mock, exam] = goal.milestones.map((m) => m.id) as [string, string, string];
      const extra = (await b.addMilestone(goal.id, { title: 'Party' })).milestones[3]!;
      expect((await b.updateMilestone(goal.id, mock, { title: 'Mock', dueDate: null })).milestones[1]).toEqual({ id: mock, title: 'Mock', order: 1 });
      const reordered = await b.reorderMilestones(goal.id, [extra.id, exam, mock, course]);
      expect(reordered.milestones.map((m) => [m.id, m.order])).toEqual([[extra.id, 0], [exam, 1], [mock, 2], [course, 3]]);
      const removed = await b.removeMilestone(goal.id, exam);
      expect(removed.milestones.map((m) => [m.id, m.order])).toEqual([[extra.id, 0], [mock, 1], [course, 2]]);
      expect(await b.getGoal(goal.id)).toEqual(removed);
    });

    it('rejects incomplete orders, unknown ids and numeric goals', async () => {
      const goal = await createSpanish();
      const [first, second] = goal.milestones.map((m) => m.id) as [string, string];
      await expect(b.reorderMilestones(goal.id, [first, second])).rejects.toEqual(code('VALIDATION'));
      await expect(b.reorderMilestones(goal.id, [first, first, second])).rejects.toEqual(code('VALIDATION'));
      await expect(b.toggleMilestone(goal.id, 'nope')).rejects.toEqual(code('NOT_FOUND'));
      await expect(b.removeMilestone(goal.id, 'nope')).rejects.toEqual(code('NOT_FOUND'));
      const run = await b.createGoal(RUN);
      await expect(b.addMilestone(run.id, { title: 'x' })).rejects.toEqual(code('VALIDATION'));
    });

    it('an empty checklist is at 0%, not done', async () => {
      const goal = await b.createGoal({ ...SPANISH, milestones: [] });
      expect(await b.getGoalProgress(goal.id)).toMatchObject({ percent: 0, current: 0, remaining: 0 });
    });
  });

  describe('summaries', () => {
    it('builds the dashboard without archived goals', async () => {
      const run = await b.createGoal(RUN);
      const spanish = await createSpanish();
      const archived = await b.createGoal(RUN);
      await b.logProgress(archived.id, { value: 400 });
      await b.archiveGoal(archived.id);
      setNow('2027-07-02T13:00:00');
      await b.logProgress(run.id, { value: 50, note: 'Race' });
      setNow('2027-07-02T14:00:00');
      await b.toggleMilestone(spanish.id, spanish.milestones[0]!.id);

      const d = await b.getDashboard();
      expect(d).toMatchObject({ date: '2027-07-02', goalCount: 2 });
      expect(d.overallPercent).toBeCloseTo((10 + 100 / 3) / 2);
      expect(d.behindGoals.map((g) => g.goal.id)).toEqual([run.id, spanish.id]);
      expect(d.upcomingMilestones.map((u) => [u.milestone.title, u.daysUntil])).toEqual([['Mock exam', 8]]);
      expect(d.recentActivity).toMatchObject([
        { type: 'milestone', title: 'Course', goalTitle: 'Spanish B2' },
        { type: 'progress', value: 50, unit: 'km', note: 'Race' },
      ]);
      expect(d.areas).toHaveLength(6);
      expect(d.areas[0]).toEqual(await b.getAreaSummary('area_health'));
      expect(d.areas[0]).toMatchObject({ percent: 10, goalCount: 1, behindCount: 1, doneCount: 0 });
      expect(d.areas[1]).toMatchObject({ percent: 0, goalCount: 0, goals: [] });
    });

    it('shows overdue milestones and looks back at past days', async () => {
      const run = await b.createGoal(RUN);
      const spanish = await createSpanish();
      await b.logProgress(run.id, { value: 100, date: '2027-03-01' });
      await b.logProgress(run.id, { value: 100, date: '2027-06-01' });
      await b.toggleMilestone(spanish.id, spanish.milestones[1]!.id);
      expect(await b.getGoalProgress(run.id, '2027-04-01')).toMatchObject({ current: 100, percent: 20 });
      expect((await b.getDashboard('2027-07-01')).upcomingMilestones).toHaveLength(1);
      await b.toggleMilestone(spanish.id, spanish.milestones[1]!.id);
      setNow('2027-07-13T12:00:00');
      expect((await b.getDashboard()).upcomingMilestones[0]).toMatchObject({ daysUntil: -3 });
      await expect(b.getDashboard('soon')).rejects.toEqual(code('VALIDATION'));
      await expect(b.getAreaSummary('nope')).rejects.toEqual(code('NOT_FOUND'));
    });

    it('returns a cumulative trend', async () => {
      const run = await b.createGoal(RUN);
      await b.logProgress(run.id, { value: 100, date: '2027-03-01' });
      await b.logProgress(run.id, { value: 25, date: '2027-03-01' });
      await b.logProgress(run.id, { value: 50, date: '2027-02-01' });
      expect((await b.getGoalTrend(run.id)).map((p) => [p.date, p.value, p.percent])).toEqual([
        ['2027-01-01', 0, 0],
        ['2027-02-01', 50, 10],
        ['2027-03-01', 175, 35],
      ]);
    });
  });

  describe('mandala chart', () => {
    const titles = ['Body', 'Rest', 'Mind', 'Work', 'Money', 'Spanish', 'People', ''];
    const actions = (...first: [string, boolean][]) => Array.from({ length: 8 }, (_, i) => ({ title: first[i]?.[0] ?? '', done: first[i]?.[1] ?? false }));

    it('does not exist until the first edit, and again after clearing it', async () => {
      expect(await b.getMandala()).toBeNull();
      const chart = await b.updateMandala({ goal: ' A calmer 2027 ' });
      expect(chart.goal).toBe('A calmer 2027');
      expect(chart.pillars).toHaveLength(8);
      expect(chart.pillars.every((p) => p.title === '' && p.actions.length === 8)).toBe(true);
      expect(await b.getMandala()).toEqual(chart);
      await b.clearMandala();
      expect(await b.getMandala()).toBeNull();
    });

    it('edits the center and one focus area without touching the rest', async () => {
      await b.updateMandalaPillar(0, { actions: actions(['Run', true], ['Stretch', false]) });
      await b.updateMandala({ goal: 'Calm', pillarTitles: titles });
      const chart = await b.updateMandalaPillar(1, { title: 'Sleep' });
      expect(chart.goal).toBe('Calm');
      expect(chart.pillars.map((p) => p.title)).toEqual(['Body', 'Sleep', ...titles.slice(2)]);
      expect(chart.pillars[0]!.actions.slice(0, 3)).toEqual([{ title: 'Run', done: true }, { title: 'Stretch', done: false }, { title: '', done: false }]);
    });

    it('never counts an empty action as done', async () => {
      const chart = await b.updateMandalaPillar(7, { actions: actions([' ', true]) });
      expect(chart.pillars[7]!.actions[0]).toEqual({ title: '', done: false });
    });

    it('rejects the wrong number of cells, long texts and unknown positions', async () => {
      await expect(b.updateMandala({ pillarTitles: ['one'] })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateMandalaPillar(0, { actions: [] })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateMandala({ goal: 'x'.repeat(121) })).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateMandalaPillar(8, { title: 'x' })).rejects.toEqual(code('VALIDATION'));
      expect(await b.getMandala()).toBeNull();
    });

    it('is part of backups: replaced, or merged by the latest edit', async () => {
      const empty = await b.exportData();
      const old = await b.updateMandala({ goal: 'Old' });
      const backup = await b.exportData();
      expect(backup.data.mandala).toEqual(old);
      setNow('2027-07-03T12:00:00');
      await b.updateMandala({ goal: 'New' });
      expect(await b.importData(backup, { mode: 'merge' })).toMatchObject({ mandala: { imported: 0, skipped: 1 } });
      expect(await b.importData(empty, { mode: 'merge' })).toMatchObject({ mandala: { imported: 0, skipped: 0 } });
      expect(await b.getMandala()).toMatchObject({ goal: 'New' });
      expect(await b.importData(JSON.stringify(backup), { mode: 'replace' })).toMatchObject({ mandala: { imported: 1 } });
      expect(await b.getMandala()).toEqual(old);
      await b.importData(empty, { mode: 'replace' });
      expect(await b.getMandala()).toBeNull();
    });
  });

  describe('backup', () => {
    const fill = async () => {
      const run = await b.createGoal({ ...RUN, why: 'Energy' });
      await b.logProgress(run.id, { value: 5, note: 'Park' });
      const spanish = await createSpanish();
      await b.toggleMilestone(spanish.id, spanish.milestones[0]!.id);
      return run;
    };

    it('round-trips through JSON into an empty app', async () => {
      await fill();
      const backup = await b.exportData();
      const other = create();
      await other.initializeApp();
      await other.createGoal(RUN); // replaced
      const result = await other.importData(JSON.stringify(backup), { mode: 'replace' });
      expect(result).toMatchObject({ goals: { imported: 2, skipped: 0 }, entries: { imported: 1, skipped: 0 } });
      expect((await other.exportData()).data).toEqual(backup.data);
      expect(await other.getDashboard()).toEqual(await b.getDashboard());
    });

    it('merges: keeps local data and only takes newer goals', async () => {
      const run = await fill();
      const backup = await b.exportData();
      setNow('2027-07-03T12:00:00');
      await b.updateGoal(run.id, { title: 'Edited later' });
      const added = await b.createGoal(RUN);
      expect(await b.importData(backup, { mode: 'merge' })).toMatchObject({ goals: { imported: 0, skipped: 2 } });
      expect(await b.getGoal(run.id)).toMatchObject({ title: 'Edited later' });
      expect(await b.getGoal(added.id)).toEqual(added);

      const newer = structuredClone(backup);
      Object.assign(newer.data.goals.find((g) => g.id === run.id)!, { title: 'From the backup', updatedAt: '2027-08-01T00:00:00.000Z' });
      expect(await b.importData(newer, { mode: 'merge' })).toMatchObject({ goals: { imported: 1, skipped: 1 } });
      expect(await b.getGoal(run.id)).toMatchObject({ title: 'From the backup' });
    });

    it('rejects bad files without touching the data', async () => {
      await fill();
      const good = await b.exportData();
      const bad = (change: (f: typeof good) => void) => {
        const copy = structuredClone(good);
        change(copy);
        return copy;
      };
      const files: unknown[] = [
        'not json',
        null,
        {},
        bad((f) => (f.schemaVersion = 99)),
        bad((f) => delete (f as Partial<typeof f>).data),
        bad((f) => (f.data.areas = [])),
        bad((f) => (f.data.entries[0]!.goalId = 'nope')),
        bad((f) => f.data.goals.push(f.data.goals[0]!)),
        bad((f) => (f.data.goals[0]!.deadline = '2020-01-01')),
      ];
      for (const file of files) await expect(b.importData(file, { mode: 'replace' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.importData(good, {} as never)).rejects.toEqual(code('VALIDATION'));
      expect((await b.exportData()).data).toEqual(good.data);
    });

    it('accepts the demo data', async () => {
      await b.importData({ ...(await b.exportData()), data: createDemoData() }, { mode: 'replace' });
      expect(await b.getGoalProgress('goal_run')).toMatchObject({ current: 190, percent: 38 });
    });
  });
});
