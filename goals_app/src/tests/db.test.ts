import { describe, expect, it } from 'vitest';
import { toDataError } from '../core/utils/errors';
import { GoalsDB } from '../data/database';
import { createDexieBackend } from '../data/dexieBackend';

describe('IndexedDB', () => {
  it('keeps the data after a reload', async () => {
    const first = new GoalsDB('reload');
    const before = createDexieBackend(first);
    await before.initializeApp();
    const goal = await before.createGoal({ kind: 'numeric', areaId: 'area_fun', title: 'Read', unit: 'books', targetValue: 24, aggregation: 'sum' });
    await before.logProgress(goal.id, { value: 1 });
    first.close();

    const after = createDexieBackend(new GoalsDB('reload'));
    expect(await after.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect(await after.getGoal(goal.id)).toEqual(goal);
    expect(await after.getGoalProgress(goal.id)).toMatchObject({ current: 1 });
  });

  it('does not lose simultaneous milestone changes', async () => {
    const b = createDexieBackend(new GoalsDB('concurrent'));
    await b.initializeApp();
    const goal = await b.createGoal({ kind: 'milestone', areaId: 'area_fun', title: 'Trip' });
    await Promise.all(['a', 'b', 'c'].map((title) => b.addMilestone(goal.id, { title })));
    expect(await b.getGoalProgress(goal.id)).toMatchObject({ remaining: 3 });
  });

  it('maps storage errors to stable codes', () => {
    const named = (name: string, inner?: object) => Object.assign(new Error('x'), { name, inner });
    expect(toDataError(named('QuotaExceededError'), 'Save').code).toBe('QUOTA');
    expect(toDataError(named('AbortError', { name: 'QuotaExceededError' }), 'Save').code).toBe('QUOTA');
    expect(toDataError(named('ConstraintError'), 'Save').code).toBe('CONFLICT');
    expect(toDataError('boom', 'Save').code).toBe('DB');
  });
});

describe('IndexedDB upgrade to v2', () => {
  it('keeps v1 data and adds the content tables', async () => {
    const { default: Dexie } = await import('dexie');
    const v1 = new Dexie('upgrade_v1');
    v1.version(1).stores({ areas: 'id', goals: 'id, areaId', entries: 'id, goalId, [goalId+date]', meta: 'key' });
    await v1.table('areas').put({ id: 'area_fun', name: 'Fun', emoji: '🎉', color: '#E0A526', order: 0 });
    await v1.table('meta').put({ key: 'areasSeeded', value: true });
    v1.close();

    const b = createDexieBackend(new GoalsDB('upgrade_v1'));
    expect(await b.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect((await b.listAreas()).map((a) => a.id)).toEqual(['area_fun']);
    expect(await b.listContent()).toEqual([]);
    await b.captureThought('works after upgrade');
    expect(await b.listInbox()).toHaveLength(1);
  });
});

describe('IndexedDB upgrade to v3', () => {
  it('opens a v2 database and adds the calendar tables', async () => {
    const { default: Dexie } = await import('dexie');
    const v2 = new Dexie('upgrade_v2');
    v2.version(1).stores({ areas: 'id', goals: 'id, areaId', entries: 'id, goalId, [goalId+date]', meta: 'key' });
    v2.version(2).stores({ content: 'id, stage, goalId', inbox: 'id, createdAt' });
    await v2.table('inbox').put({ id: 'inbox_1', text: 'kept', createdAt: '2027-01-01T00:00:00.000Z' });
    await v2.table('meta').put({ key: 'areasSeeded', value: true });
    v2.close();

    const b = createDexieBackend(new GoalsDB('upgrade_v2'));
    expect((await b.listInbox()).map((i) => i.text)).toEqual(['kept']);
    expect(await b.listPlans('2027-01-01', '2027-01-31')).toEqual([]);
  });
});

describe('IndexedDB upgrade to v4', () => {
  it('opens a v3 database and adds the books table', async () => {
    const { default: Dexie } = await import('dexie');
    const v3 = new Dexie('upgrade_v3');
    v3.version(1).stores({ areas: 'id', goals: 'id, areaId', entries: 'id, goalId, [goalId+date]', meta: 'key' });
    v3.version(2).stores({ content: 'id, stage, goalId', inbox: 'id, createdAt' });
    v3.version(3).stores({ plans: 'id, date, goalId, contentId', planStates: 'id, planId', priorities: 'date' });
    await v3.table('priorities').put({ date: '2027-01-01', slots: [{ id: 'p', text: 'kept' }, null, null] });
    v3.close();
    const b = createDexieBackend(new GoalsDB('upgrade_v3'));
    expect((await b.getPriorities('2027-01-01')).slots[0]?.text).toBe('kept');
    expect(await b.listBooks()).toEqual([]);
  });
});

describe('IndexedDB upgrade to v6', () => {
  it('keeps plans that were shared, forgets their sync state and adds tasks', async () => {
    const { default: Dexie } = await import('dexie');
    const v5 = new Dexie('upgrade_v5');
    v5.version(1).stores({ areas: 'id', goals: 'id, areaId', entries: 'id, goalId, [goalId+date]', meta: 'key' });
    v5.version(2).stores({ content: 'id, stage, goalId', inbox: 'id, createdAt' });
    v5.version(3).stores({ plans: 'id, date, goalId, contentId', planStates: 'id, planId', priorities: 'date' });
    v5.version(4).stores({ books: 'id, status, goalId' });
    v5.version(5).stores({ syncBase: '[table+id], table' });
    const at = '2027-01-01T00:00:00.000Z';
    await v5.table('plans').put({ id: 'p', title: 'Cena', date: '2027-01-01', type: 'date', createdAt: at, updatedAt: at });
    await v5.table('syncBase').bulkPut([{ table: 'plans', id: 'p', fields: {} }, { table: 'content', id: 'c', fields: {} }]);
    v5.close();
    const db = new GoalsDB('upgrade_v5');
    const b = createDexieBackend(db);
    expect(await b.listPlans('2027-01-01', '2027-01-01')).toHaveLength(1);
    expect((await db.syncBase.toArray()).map((x) => x.table)).toEqual(['content']);
    expect(await b.listTasks()).toEqual([]);
  });
});
