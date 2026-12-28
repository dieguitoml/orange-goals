import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createMemoryBackend } from '../mock/memoryBackend';

let n = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`tasks_${n++}`))],
  ['memory', () => createMemoryBackend(null)],
];

describe.each(implementations)('daily tasks contract: %s', (_name, create) => {
  let b: GoalsBackend;
  const day = (d: string) => vi.setSystemTime(new Date(`${d}T12:00:00`));
  const shown = async () => (await b.getToday()).tasks.map((t) => t.title);
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    day('2027-03-10');
    b = create();
    await b.initializeApp();
  });
  afterEach(() => vi.useRealTimers());

  it('daily tasks start over each day; the others stay until done, then go', async () => {
    const water = await b.createTask({ title: 'Agua', daily: true });
    const call = await b.createTask({ title: 'Llamar' });
    expect(call.daily).toBe(false);
    expect(await b.toggleTask(water.id)).toMatchObject({ doneDate: '2027-03-10' });
    day('2027-03-11');
    expect((await shown()).sort()).toEqual(['Agua', 'Llamar']);
    expect((await b.listTasks()).find((t) => t.id === water.id)!.doneDate).not.toBe('2027-03-11');
    await b.toggleTask(call.id);
    expect(await shown()).toHaveLength(2);
    day('2027-03-12');
    expect(await shown()).toEqual(['Agua']);
  });

  it('unticks, edits, stops repeating and deletes', async () => {
    const t = await b.createTask({ title: 'Agua', daily: true });
    await b.toggleTask(t.id);
    expect(await b.toggleTask(t.id)).not.toHaveProperty('doneDate');
    await b.toggleTask(t.id);
    day('2027-03-11');
    expect(await b.updateTask(t.id, { title: 'Beber agua', daily: false })).toMatchObject({ title: 'Beber agua' });
    expect(await shown()).toEqual(['Beber agua']); // ticked yesterday, but still to do
    await b.deleteTask(t.id);
    expect(await b.listTasks()).toEqual([]);
    await expect(b.toggleTask(t.id)).rejects.toEqual(code('NOT_FOUND'));
    await expect(b.createTask({ title: ' ' })).rejects.toEqual(code('VALIDATION'));
  });

  it('travels in backups', async () => {
    await b.createTask({ title: 'Agua', daily: true });
    const other = create();
    await other.initializeApp();
    expect(await other.importData(await b.exportData(), { mode: 'merge' })).toMatchObject({ tasks: { imported: 1 } });
    expect(await other.listTasks()).toEqual(await b.listTasks());
  });
});
