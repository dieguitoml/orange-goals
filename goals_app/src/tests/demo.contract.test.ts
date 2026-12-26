import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`demo_${dbCount++}`), { seedDemo: true })],
  ['memory', () => createMemoryBackend(null, { seedDemo: true })],
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-03-10T12:00:00'));
});
afterEach(() => vi.useRealTimers());

describe.each(implementations)('example data contract: %s', (_name, create) => {
  let b: GoalsBackend;
  const demo = () => createDemoData();

  beforeEach(() => {
    b = create();
  });

  it('fills an empty app once, in Spanish, with every feature populated', async () => {
    expect(await b.initializeApp()).toEqual({ seededAreas: 6, demoLoaded: true });
    expect(await b.getDemoStatus()).toEqual({ active: true });
    expect((await b.listGoals()).map((g) => g.title)).toEqual(expect.arrayContaining(['Correr 500 km', 'Gym 3 veces por semana', 'Leer 24 libros']));
    expect((await b.listAreas())[0]!.name).toBe('Salud');
    expect(await b.listContent()).toHaveLength(demo().content!.length);
    expect(await b.listBooks()).toHaveLength(5);
    expect((await b.getToday()).plans.length).toBeGreaterThan(0);
    expect((await b.getMandala())?.goal).toBe('Un 2027 tranquila y fuerte');
    // Sourced entries were rebuilt: 9 posted cards and 2 finished books.
    expect((await b.getGoalProgress('goal_posts')).current).toBe(9);
    expect((await b.getGoalProgress('goal_read')).current).toBe(2);

    expect(await b.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect(await b.listGoals()).toHaveLength(demo().goals.length);
  });

  it('clears only the example data and keeps what the user made, for good', async () => {
    await b.initializeApp();
    const mine = await b.createGoal({ kind: 'numeric', areaId: 'area_money', title: 'Mi meta', unit: '€', targetValue: 100, aggregation: 'sum', startDate: '2027-01-01' });
    await b.logProgress(mine.id, { value: 10 });
    await b.checkIn('goal_water', '2027-03-10'); // on an example habit: goes with it
    const card = await b.createContent({ title: 'Mi idea', goalId: 'goal_posts' });
    await b.setPriority('2027-03-10', 1, 'Lo mío');
    await b.captureThought('Una idea mía');

    const { removed } = await b.clearDemoData();
    expect(removed).toBeGreaterThan(20);
    expect(await b.getDemoStatus()).toEqual({ active: false });
    expect((await b.listGoals()).map((g) => g.id)).toEqual([mine.id]);
    expect((await b.listEntries(mine.id)).map((e) => e.value)).toEqual([10]);
    expect(await b.listContent()).toEqual([expect.objectContaining({ id: card.id, title: 'Mi idea' })]);
    expect((await b.listContent())[0]!.goalId).toBeUndefined();
    expect((await b.listInbox()).map((i) => i.text)).toEqual(['Una idea mía']);
    expect(await b.listBooks()).toEqual([]);
    expect((await b.getPriorities('2027-03-10')).slots.flatMap((s) => (s ? [s.text] : []))).toEqual(['Lo mío']);
    expect(await b.getMandala()).toBeNull();
    expect(await b.getSettings()).toEqual({});
    expect(await b.listAreas()).toHaveLength(6);

    expect(await b.clearDemoData()).toEqual({ removed: 0 });
    expect(await b.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect((await b.listGoals()).map((g) => g.id)).toEqual([mine.id]);
  });

  it('keeps the chart when the user has made it their own', async () => {
    await b.initializeApp();
    await b.updateMandala({ goal: 'Mi año' });
    await b.clearDemoData();
    expect((await b.getMandala())?.goal).toBe('Mi año');
  });
});

describe('example data: start-up decisions', () => {
  it('never loads into an app that already has the user data', async () => {
    const name = `demo_existing_${dbCount++}`;
    const plain = createDexieBackend(new GoalsDB(name));
    await plain.initializeApp();
    await plain.createGoal({ kind: 'milestone', areaId: 'area_fun', title: 'Viajar', startDate: '2027-01-01' });

    const app = createDexieBackend(new GoalsDB(name), { seedDemo: true });
    expect(await app.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect(await app.getDemoStatus()).toEqual({ active: false });
    expect((await app.listGoals()).map((g) => g.title)).toEqual(['Viajar']);
    expect(await app.clearDemoData()).toEqual({ removed: 0 });

    const memory = createMemoryBackend(await plain.exportData().then((f) => f.data), { seedDemo: true });
    expect(await memory.initializeApp()).toEqual({ seededAreas: 0, demoLoaded: false });
    expect(await memory.getDemoStatus()).toEqual({ active: false });
  });

  it('does not load when the app is built without seedDemo (the default)', async () => {
    const b = createDexieBackend(new GoalsDB(`demo_off_${dbCount++}`));
    expect(await b.initializeApp()).toEqual({ seededAreas: 6, demoLoaded: false });
    expect(await b.listGoals()).toEqual([]);
  });

  it('the default memory backend starts with removable example data', async () => {
    const b = createMemoryBackend();
    await b.initializeApp();
    expect(await b.getDemoStatus()).toEqual({ active: true });
    await b.clearDemoData();
    expect(await b.listGoals()).toEqual([]);
  });

  it('renames seeded areas still carrying their English name, leaving edited ones alone', async () => {
    const db = new GoalsDB(`demo_legacy_${dbCount++}`);
    await db.open();
    await db.areas.bulkPut([
      { id: 'area_health', name: 'Health', emoji: '💪', color: '#F07F2E', order: 0 },
      { id: 'area_money', name: 'Ahorros', emoji: '💰', color: '#4C9F70', order: 2 },
    ]);
    await db.meta.put({ key: 'areasSeeded', value: true });
    const b = createDexieBackend(db);
    await b.initializeApp();
    expect((await b.listAreas()).map((a) => [a.name, a.emoji])).toEqual([
      ['Salud', '🌸'],
      ['Ahorros', '💰'],
    ]);
  });
});
