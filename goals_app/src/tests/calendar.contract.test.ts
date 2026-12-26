import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`calendar_${dbCount++}`))],
  ['memory', () => createMemoryBackend(null)],
];

// Today: Wednesday 2027-01-20. Mon 18, Fri 22, Mon 25…
describe.each(implementations)('calendar contract: %s', (_name, create) => {
  let b: GoalsBackend;
  let gym: string;
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });
  const GYM_PLAN = { title: 'Gym', date: '2027-01-04', time: '07:00', type: 'gym' as const, repeat: { weekdays: [1, 3, 5] } };
  const days = async (start: string, end: string) => (await b.listPlans(start, end)).map((o) => `${o.date} ${o.plan.title}${o.done ? ' ✓' : ''}${o.skipped ? ' ⤼' : ''}`);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-20T12:00:00'));
    b = create();
    await b.initializeApp();
    gym = (await b.createGoal({ kind: 'habit', areaId: 'area_health', title: 'Gym 3×/week', frequency: { per: 'week', times: 3 }, startDate: '2027-01-04' })).id;
  });
  afterEach(() => vi.useRealTimers());

  describe('plans', () => {
    it('creates single and repeating plans and expands them sorted by date then time', async () => {
      await b.createPlan(GYM_PLAN);
      await b.createPlan({ title: 'Dinner with Ana', date: '2027-01-22', time: '20:30', type: 'date' });
      await b.createPlan({ title: 'Groceries', date: '2027-01-22' });
      expect(await days('2027-01-18', '2027-01-23')).toEqual(['2027-01-18 Gym', '2027-01-20 Gym', '2027-01-22 Groceries', '2027-01-22 Gym', '2027-01-22 Dinner with Ana']);
      expect(await days('2027-01-01', '2027-01-03')).toEqual([]);
      await expect(b.listPlans('2027-01-01', '2028-06-01')).rejects.toEqual(code('VALIDATION'));
      expect(await b.listPlans('2027-01-10', '2027-01-01')).toEqual([]);
    });

    it('validates times, repeat and links', async () => {
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', time: '7:00' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', time: '09:00', endTime: '08:00' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', endTime: '08:00' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', repeat: { weekdays: [] } })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', repeat: { weekdays: [1, 1] } })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', repeat: { weekdays: [1], until: '2027-01-01' } })).rejects.toEqual(code('VALIDATION'));
      const milestone = await b.createGoal({ kind: 'milestone', areaId: 'area_fun', title: 'Trip' });
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', goalId: milestone.id })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createPlan({ title: 'x', date: '2027-01-20', contentId: 'nope' })).rejects.toEqual(code('NOT_FOUND'));
    });

    it('ticks, unticks and skips occurrences; future ticks are refused', async () => {
      const plan = await b.createPlan(GYM_PLAN);
      expect(await b.togglePlanDone(plan.id, '2027-01-18')).toMatchObject({ done: true, skipped: false });
      await b.setPlanSkipped(plan.id, '2027-01-22', true);
      await expect(b.togglePlanDone(plan.id, '2027-01-22')).rejects.toEqual(code('VALIDATION'));
      await expect(b.togglePlanDone(plan.id, '2027-01-19')).rejects.toEqual(code('VALIDATION')); // a Tuesday
      expect(await days('2027-01-18', '2027-01-22')).toEqual(['2027-01-18 Gym ✓', '2027-01-20 Gym', '2027-01-22 Gym ⤼']);
      expect(await b.togglePlanDone(plan.id, '2027-01-18')).toMatchObject({ done: false });
      expect(await b.setPlanSkipped(plan.id, '2027-01-22', false)).toMatchObject({ skipped: false });
    });

    it('a ticked plan linked to a habit checks in, never twice on a day', async () => {
      const plan = await b.createPlan({ ...GYM_PLAN, goalId: gym });
      await b.togglePlanDone(plan.id, '2027-01-18');
      await b.checkIn(gym, '2027-01-20');
      await b.togglePlanDone(plan.id, '2027-01-20'); // already checked in by hand: no second entry
      const entries = await b.listEntries(gym);
      expect(entries.map((e) => [e.date, e.source?.type ?? 'manual'])).toEqual([['2027-01-18', 'plan'], ['2027-01-20', 'manual']]);
      await expect(b.undoCheckIn(gym, '2027-01-18')).rejects.toEqual(code('CONFLICT'));
      await b.togglePlanDone(plan.id, '2027-01-18');
      await b.togglePlanDone(plan.id, '2027-01-20');
      expect((await b.listEntries(gym)).map((e) => e.date)).toEqual(['2027-01-20']);
    });

    it('schedule changes drop future ticks but keep past ones as history; goal changes move the check-ins', async () => {
      const other = await b.createGoal({ kind: 'habit', areaId: 'area_health', title: 'Move', frequency: { per: 'day' }, startDate: '2027-01-01' });
      const plan = await b.createPlan({ ...GYM_PLAN, goalId: gym });
      await b.togglePlanDone(plan.id, '2027-01-18');
      await b.setPlanSkipped(plan.id, '2027-01-22', true);
      await b.updatePlan(plan.id, { repeat: { weekdays: [2, 4] } }); // Tue/Thu from now on
      expect(await days('2027-01-18', '2027-01-23')).toEqual(['2027-01-18 Gym ✓', '2027-01-19 Gym', '2027-01-21 Gym']);
      expect(await b.listEntries(gym)).toHaveLength(1);
      await b.updatePlan(plan.id, { goalId: other.id });
      expect(await b.listEntries(gym)).toEqual([]);
      expect((await b.listEntries(other.id)).map((e) => e.date)).toEqual(['2027-01-18']);
      await b.updatePlan(plan.id, { time: null, note: 'Legs' });
      expect((await b.getPlan(plan.id)).time).toBeUndefined();
    });

    it('deleting a plan removes its ticks and check-ins; deleting the goal or card unlinks it', async () => {
      const card = await b.createContent({ title: 'Gym bag video' });
      const plan = await b.createPlan({ ...GYM_PLAN, goalId: gym, contentId: card.id });
      await b.togglePlanDone(plan.id, '2027-01-18');
      await expect(b.updateGoal(gym, { status: 'done' })).resolves.toBeTruthy();
      await b.deleteContent(card.id);
      expect((await b.getPlan(plan.id)).contentId).toBeUndefined();
      const p2 = await b.createPlan({ title: 'Once', date: '2027-01-19', goalId: gym });
      await b.togglePlanDone(p2.id, '2027-01-19');
      await b.deletePlan(p2.id);
      expect((await b.listEntries(gym)).map((e) => e.date)).toEqual(['2027-01-18']);
      await b.deleteGoal(gym);
      expect((await b.getPlan(plan.id)).goalId).toBeUndefined();
      await expect(b.getPlan(p2.id)).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('today', () => {
    it('collects plans, priorities, carry-over, content, milestones and habits due', async () => {
      await b.createPlan({ ...GYM_PLAN, goalId: gym });
      await b.createPlan({ title: 'Dinner', date: '2027-01-20', time: '20:30', type: 'date' });
      await b.createContent({ title: 'Gym bag', stage: 'toRecord' });
      await b.createContent({ title: 'Meal prep', stage: 'toEdit' });
      await b.createGoal({ kind: 'milestone', areaId: 'area_learning', title: 'B2', startDate: '2027-01-01', milestones: [{ title: 'Book exam', dueDate: '2027-01-19' }, { title: 'Later', dueDate: '2027-03-01' }] });
      await b.setPriority('2027-01-19', 0, 'Edit reel');
      await b.setPriority('2027-01-19', 1, 'Call mum');
      await b.togglePriority('2027-01-19', 1);
      await b.setPriority('2027-01-20', 0, 'Plan week');
      await b.captureThought('x');

      const t = await b.getToday();
      expect(t.date).toBe('2027-01-20');
      expect(t.plans.map((o) => o.plan.title)).toEqual(['Gym', 'Dinner']);
      expect(t.priorities.map((p) => p?.text ?? null)).toEqual(['Plan week', null, null]);
      expect(t.carryOver.map((p) => p.text)).toEqual(['Edit reel']);
      expect([t.contentToRecord.length, t.contentToEdit.length, t.inboxCount]).toEqual([1, 1, 1]);
      expect(t.milestonesDue.map((m) => m.milestone.title)).toEqual(['Book exam']);
      expect(t.habitsDue.map((h) => h.goal.id)).toEqual([gym]);

      for (const d of ['2027-01-18', '2027-01-19', '2027-01-20']) await b.checkIn(gym, d);
      expect((await b.getToday()).habitsDue).toEqual([]);
    });

    it('priorities: three slots, edit, tick, clear', async () => {
      await b.setPriority('2027-01-20', 2, 'C');
      let day = await b.setPriority('2027-01-20', 2, 'C2');
      expect(day.slots.map((s) => s?.text ?? null)).toEqual([null, null, 'C2']);
      day = await b.togglePriority('2027-01-20', 2);
      expect(day.slots[2]?.doneAt).toBeTruthy();
      day = await b.setPriority('2027-01-20', 2, null);
      expect(day.slots).toEqual([null, null, null]);
      await expect(b.setPriority('2027-01-20', 3, 'x')).rejects.toEqual(code('VALIDATION'));
      await expect(b.togglePriority('2027-01-20', 0)).rejects.toEqual(code('NOT_FOUND'));
      expect(await b.getPriorities('2027-02-01')).toEqual({ date: '2027-02-01', slots: [null, null, null] });
    });

    it('turns thoughts into plans and priorities', async () => {
      const a = await b.captureThought('Film deadlift form\nwith Ana at the gym');
      const plan = await b.inboxToPlan(a.id, { date: '2027-01-22', time: '18:00', type: 'content' });
      expect(plan).toMatchObject({ title: 'Film deadlift form', date: '2027-01-22', time: '18:00', type: 'content', note: 'Film deadlift form\nwith Ana at the gym' });
      for (const text of ['one', 'two', 'three']) await b.inboxToPriority((await b.captureThought(text)).id, '2027-01-20');
      const extra = await b.captureThought('four');
      await expect(b.inboxToPriority(extra.id, '2027-01-20')).rejects.toEqual(code('CONFLICT'));
      expect((await b.listInbox()).map((i) => i.text)).toEqual(['four']);
    });
  });

  describe('backup', () => {
    it('round-trips plans, ticks and priorities and rebuilds plan check-ins', async () => {
      const plan = await b.createPlan({ ...GYM_PLAN, goalId: gym });
      await b.togglePlanDone(plan.id, '2027-01-18');
      await b.setPriority('2027-01-20', 0, 'A');
      const file = await b.exportData();
      const other = create();
      expect(await other.importData(file, { mode: 'replace' })).toMatchObject({ plans: { imported: 1 }, planStates: { imported: 1 }, priorities: { imported: 1 } });
      expect((await other.exportData()).data).toEqual(file.data);

      const tampered = structuredClone(file);
      tampered.data.entries = tampered.data.entries.filter((e) => !e.source);
      tampered.data.planStates!.push({ id: 'plan_gone|2027-01-18', planId: 'plan_gone', date: '2027-01-18', doneAt: '2027-01-18T08:00:00.000Z' });
      await other.importData(tampered, { mode: 'replace' });
      expect((await other.listEntries(gym)).map((e) => e.source?.type)).toEqual(['plan']);
      expect((await other.exportData()).data.planStates).toHaveLength(1);
    });

    it('demo data has a week of plans and today', async () => {
      await b.importData({ ...(await b.exportData()), data: createDemoData() }, { mode: 'replace' });
      const t = await b.getToday();
      expect(t.plans.length).toBeGreaterThan(0);
      expect(t.priorities.some(Boolean)).toBe(true);
    });
  });
});
