import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import type { HabitGoalInput } from '../core/types';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`habit_${dbCount++}`))],
  ['memory', () => createMemoryBackend(null)],
];
const GYM: HabitGoalInput = { kind: 'habit', areaId: 'area_health', title: 'Gym 3×/week', frequency: { per: 'week', times: 3 }, startDate: '2027-01-04' };

describe.each(implementations)('habit contract: %s', (_name, create) => {
  let b: GoalsBackend;
  let gym: string;
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-21T12:00:00')); // Thursday
    b = create();
    await b.initializeApp();
    gym = (await b.createGoal(GYM)).id;
  });
  afterEach(() => vi.useRealTimers());

  it('creates habits and validates the frequency', async () => {
    expect(await b.getGoal(gym)).toMatchObject({ kind: 'habit', frequency: { per: 'week', times: 3 }, deadline: '2027-12-31' });
    await expect(b.createGoal({ ...GYM, frequency: { per: 'week', times: 8 } })).rejects.toEqual(code('VALIDATION'));
    await expect(b.createGoal({ ...GYM, frequency: { per: 'month' } } as never)).rejects.toEqual(code('VALIDATION'));
    expect(await b.updateGoal(gym, { frequency: { per: 'day' } })).toMatchObject({ frequency: { per: 'day' } });
    await expect(b.updateGoal(gym, { unit: 'x' })).rejects.toEqual(code('VALIDATION'));
  });

  it('checks in once per day, undoes, and refuses numeric logging and future days', async () => {
    const e = await b.checkIn(gym);
    expect(e).toMatchObject({ date: '2027-01-21', value: 1 });
    await expect(b.checkIn(gym, '2027-01-21')).rejects.toEqual(code('CONFLICT'));
    await expect(b.checkIn(gym, '2027-01-22')).rejects.toEqual(code('VALIDATION'));
    await expect(b.logProgress(gym, { value: 1 })).rejects.toEqual(code('VALIDATION'));
    await b.checkIn(gym, '2027-01-19');
    expect((await b.listEntries(gym)).map((x) => x.date)).toEqual(['2027-01-19', '2027-01-21']);
    await b.undoCheckIn(gym, '2027-01-21');
    await expect(b.undoCheckIn(gym, '2027-01-21')).rejects.toEqual(code('NOT_FOUND'));
    const goal = await b.createGoal({ kind: 'numeric', areaId: 'area_fun', title: 'Read', unit: 'books', targetValue: 2, aggregation: 'sum' });
    await expect(b.checkIn(goal.id)).rejects.toEqual(code('VALIDATION'));
  });

  it('reports adherence, streak and this week', async () => {
    for (const d of ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13', '2027-01-15', '2027-01-19']) await b.checkIn(gym, d);
    const p = await b.getGoalProgress(gym);
    expect(p).toMatchObject({ current: 2, habit: { adherencePercent: 100, streak: 2, bestStreak: 2, thisPeriod: { done: 1, target: 3 } } });
    expect(p.projectedFinish).toBeUndefined();
    const d = await b.getDashboard();
    expect(d.recentActivity).toContainEqual(expect.objectContaining({ type: 'checkIn', goalId: gym, date: '2027-01-19' }));
  });

  it('a card linked to a habit checks in, without a second check-in on a day already done', async () => {
    const card = await b.createContent({ title: 'Gym vlog', goalId: gym });
    await b.checkIn(gym, '2027-01-20');
    await b.moveContent(card.id, 'posted', { postedDate: '2027-01-20' });
    expect(await b.listEntries(gym)).toHaveLength(1); // the manual one stays the only check-in
    await b.updateContent(card.id, { postedDate: '2027-01-21' });
    const entries = await b.listEntries(gym);
    expect(entries.map((e) => [e.date, !!e.source])).toEqual([['2027-01-20', false], ['2027-01-21', true]]);
    await expect(b.undoCheckIn(gym, '2027-01-21')).rejects.toEqual(code('CONFLICT'));
    await b.moveContent(card.id, 'ready');
    expect(await b.listEntries(gym)).toHaveLength(1);
  });

  it('backups keep habits; two check-ins on one day are rejected', async () => {
    await b.checkIn(gym, '2027-01-20');
    const file = await b.exportData();
    const other = create();
    await other.importData(file, { mode: 'replace' });
    expect((await other.exportData()).data).toEqual(file.data);
    const dup = structuredClone(file);
    dup.data.entries.push({ ...dup.data.entries[0]!, id: 'entry_dup' });
    await expect(b.importData(dup, { mode: 'replace' })).rejects.toEqual(code('VALIDATION'));
  });

  it('demo data has habits', async () => {
    await b.importData({ ...(await b.exportData()), data: createDemoData() }, { mode: 'replace' });
    const habits = (await b.listGoals()).filter((g) => g.kind === 'habit');
    expect(habits.length).toBeGreaterThanOrEqual(2);
    for (const h of habits) expect((await b.getGoalProgress(h.id)).habit?.streak).toBeGreaterThan(0);
  });
});
