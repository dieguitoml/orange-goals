import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import { merge, sharedFields } from '../core/sync';
import { GoalsDB } from '../data/database';
import { createDexieBackend } from '../data/dexieBackend';
import { connectMirror, disconnectMirror, mirror, type SharedStore } from '../sync/mirror';

let n = 0;
const REALM = 'rlm1';

interface Device {
  db: GoalsDB;
  api: GoalsBackend;
  sync: () => ReturnType<typeof mirror>;
}

describe('sharing content and calendar', () => {
  let shared: SharedStore;
  let access: boolean;
  let ana: Device;
  let bea: Device;

  const device = async (seedDemo = false): Promise<Device> => {
    const db = new GoalsDB(`sync_${n++}`);
    const api = createDexieBackend(db, { seedDemo });
    await api.initializeApp();
    await connectMirror(db, REALM);
    return { db, api, sync: () => mirror(db, shared, REALM, async () => access) };
  };
  /** Both send and receive until nothing moves. */
  const settle = async () => {
    for (let i = 0; i < 6; i++) if ([await ana.sync(), await bea.sync()].every((r) => r === 'unchanged') && i > 0) return;
    throw new Error('never settles');
  };
  const later = () => vi.setSystemTime(Date.now() + 60_000);
  const board = async (d: Device) => (await d.api.listContent()).map(({ goalId: _g, ...c }) => c);
  const plans = async (d: Device) => (await d.api.listPlans('2027-01-01', '2027-12-31')).map(({ plan: { goalId: _g, ...plan }, ...o }) => ({ ...o, plan }));
  const expectEqual = async () => {
    expect(await board(ana)).toEqual(await board(bea));
    expect(await plans(ana)).toEqual(await plans(bea));
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-07-02T12:00:00'));
    access = true;
    const store = new Dexie(`shared_${n++}`);
    store.version(1).stores({ content: 'key, realmId', plans: 'key, realmId', planStates: 'key, realmId' });
    shared = store as SharedStore;
    ana = await device();
    bea = await device();
  });
  afterEach(() => vi.useRealTimers());

  it('combines what both already had', async () => {
    await ana.api.createContent({ title: 'Ana 1' });
    await ana.api.createContent({ title: 'Ana 2' });
    later();
    await bea.api.createContent({ title: 'Bea 1' });
    await bea.api.createPlan({ title: 'Cena', date: '2027-07-10', time: '21:00' });
    await settle();
    expect((await board(ana)).map((c) => c.title).sort()).toEqual(['Ana 1', 'Ana 2', 'Bea 1']);
    expect(await plans(ana)).toHaveLength(1);
    await expectEqual();
  });

  it('passes on edits, cleared fields, moves, ticks and deletions', async () => {
    const card = await ana.api.createContent({ title: 'Reel', notes: 'Con música' });
    const plan = await ana.api.createPlan({ title: 'Gym', date: '2027-06-01', type: 'gym', repeat: { weekdays: [3, 5] } });
    await settle();
    later();
    await bea.api.updateContent(card.id, { title: 'Reel nuevo', notes: null });
    await bea.api.moveContent(card.id, 'toRecord');
    await bea.api.togglePlanDone(plan.id, '2027-07-02');
    await settle();
    expect(await ana.api.getContent(card.id)).toMatchObject({ title: 'Reel nuevo', stage: 'toRecord' });
    expect(await ana.api.getContent(card.id)).not.toHaveProperty('notes');
    expect((await ana.api.listPlans('2027-07-02', '2027-07-02'))[0]).toMatchObject({ done: true });
    later();
    await ana.api.togglePlanDone(plan.id, '2027-07-02');
    await ana.api.deleteContent(card.id);
    await settle();
    expect((await bea.api.listPlans('2027-07-02', '2027-07-02'))[0]).toMatchObject({ done: false });
    expect(await bea.api.listContent()).toEqual([]);
    await ana.api.deletePlan(plan.id);
    await settle();
    expect(await plans(bea)).toEqual([]);
    expect(await shared.table('planStates').count()).toBe(0);
  });

  it('keeps both edits when they touch different things on the same card', async () => {
    const card = await ana.api.createContent({ title: 'Reel' });
    await settle();
    later();
    await ana.api.updateContent(card.id, { script: 'Hola' });
    later();
    await bea.api.updateContent(card.id, { hook: '¿Sabías que…?' });
    await settle();
    expect(await ana.api.getContent(card.id)).toMatchObject({ script: 'Hola', hook: '¿Sabías que…?' });
    await expectEqual();
  });

  it('takes the last edit when both change the same thing', async () => {
    const card = await ana.api.createContent({ title: 'Reel' });
    await settle();
    later();
    await ana.api.updateContent(card.id, { title: 'Primero' });
    later();
    await bea.api.updateContent(card.id, { title: 'Último' });
    await settle();
    expect((await board(ana))[0]!.title).toBe('Último');
    await expectEqual();
  });

  it('counts toward the goal of whoever linked it, also when the other one posts it', async () => {
    const goal = await ana.api.createGoal({ kind: 'numeric', areaId: 'area_career', title: 'Reels', unit: 'reels', targetValue: 50, aggregation: 'sum', startDate: '2027-01-01' });
    const card = await ana.api.createContent({ title: 'Reel', goalId: goal.id });
    await settle();
    expect(await bea.api.getContent(card.id)).not.toHaveProperty('goalId');
    expect(JSON.stringify(await shared.table('content').toArray())).not.toContain(goal.id);
    later();
    await bea.api.moveContent(card.id, 'posted');
    await settle();
    expect(await ana.api.getGoalProgress(goal.id)).toMatchObject({ current: 1 });
    expect(await ana.api.getContent(card.id)).toMatchObject({ goalId: goal.id, stage: 'posted' });
    later();
    await bea.api.moveContent(card.id, 'ready');
    await settle();
    expect(await ana.api.getGoalProgress(goal.id)).toMatchObject({ current: 0 });
  });

  it('shares nothing else', async () => {
    await ana.api.captureThought('Privado');
    await ana.api.setPriority('2027-07-02', 0, 'Privado');
    await ana.api.updateMandala({ goal: 'Privado' });
    await settle();
    expect(await bea.api.listInbox()).toEqual([]);
    expect((await bea.api.getPriorities('2027-07-02')).slots).toEqual([null, null, null]);
    expect(await bea.api.getMandala()).toBeNull();
  });

  it('never deletes anything when access is lost, and keeps everything after stopping', async () => {
    await ana.api.createContent({ title: 'Reel' });
    await settle();
    await shared.table('content').clear(); // what losing access looks like
    access = false;
    expect(await bea.sync()).toBe('gone');
    expect(await bea.api.listContent()).toHaveLength(1);
    access = true;
    await disconnectMirror(bea.db);
    expect(await bea.sync()).toBe('gone');
    expect(await bea.api.listContent()).toHaveLength(1);
  });

  it('keeps an edit made while a round is running', async () => {
    const card = await ana.api.createContent({ title: 'Reel' });
    await settle();
    later();
    await bea.api.updateContent(card.id, { hook: 'Gancho' });
    await bea.sync();
    const editing = vi.fn(async () => {
      later();
      await ana.api.updateContent(card.id, { title: 'Editado a la vez' });
    });
    // The edit lands between reading the local data and writing the result.
    const original = shared.transaction.bind(shared);
    vi.spyOn(shared, 'transaction').mockImplementationOnce(((...args: Parameters<typeof original>) => Dexie.Promise.resolve(editing()).then(() => original(...args))) as never);
    await ana.sync();
    expect(editing).toHaveBeenCalled();
    expect(await ana.api.getContent(card.id)).toMatchObject({ title: 'Editado a la vez', hook: 'Gancho' });
    await settle();
    expect(await bea.api.getContent(card.id)).toMatchObject({ title: 'Editado a la vez', hook: 'Gancho' });
  });

  it('recovers when it stops between sending and saving', async () => {
    const card = await ana.api.createContent({ title: 'Reel' });
    await settle();
    later();
    await ana.api.updateContent(card.id, { title: 'Nuevo' });
    vi.spyOn(ana.db, 'transaction').mockImplementationOnce(ana.db.transaction.bind(ana.db) as never).mockImplementationOnce((() => Promise.reject(new Error('closed'))) as never);
    await expect(ana.sync()).rejects.toThrow('closed');
    await settle();
    expect((await board(bea))[0]!.title).toBe('Nuevo');
    await expectEqual();
  });

  it('leaves records from a newer version of the app alone', async () => {
    const card = await ana.api.createContent({ title: 'Reel' });
    await settle();
    const [row] = await shared.table('content').toArray();
    await shared.table('content').put({ ...row, format: 'hologram', color: 'red' });
    await shared.table('content').put({ ...row, key: 'x', id: 'content_x', format: 'hologram' });
    later();
    await ana.api.updateContent(card.id, { title: 'Otro' });
    await ana.sync();
    expect(await shared.table('content').get(row.key)).toMatchObject({ format: 'hologram', color: 'red', title: 'Reel' });
    expect(await ana.api.listContent()).toHaveLength(1);
  });

  it('refuses to replace all the data while sharing', async () => {
    const backup = await ana.api.exportData();
    await expect(ana.api.importData(backup, { mode: 'replace' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await disconnectMirror(ana.db);
    await ana.api.importData(backup, { mode: 'replace' });
  });

  it('keeps fields that depend on each other together', () => {
    const base = { title: 'Cena', date: '2027-07-10', time: '20:00', endTime: '22:00', type: 'date', createdAt: 'x', updatedAt: '2027-01-01T00:00:00.000Z' };
    const local = { ...base, endTime: '21:00', updatedAt: '2027-01-02T00:00:00.000Z' };
    const other = { ...base, time: '21:30', updatedAt: '2027-01-03T00:00:00.000Z' };
    expect(merge('plans', base, local, other)).toMatchObject({ time: '21:30', endTime: '22:00' });
    expect(sharedFields('plans', { ...base, goalId: 'g', id: 'p' })).toEqual(base);
  });
});
