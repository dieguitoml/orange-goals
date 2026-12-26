import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`books_${dbCount++}`))],
  ['memory', () => createMemoryBackend(null)],
];

describe.each(implementations)('bookshelf contract: %s', (_name, create) => {
  let b: GoalsBackend;
  let read: string;
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });
  const sourced = async () => (await b.listEntries(read)).filter((e) => e.source);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-03-10T12:00:00'));
    b = create();
    await b.initializeApp();
    read = (await b.createGoal({ kind: 'numeric', areaId: 'area_learning', title: 'Read 24 books', unit: 'books', targetValue: 24, aggregation: 'sum', startDate: '2027-01-01' })).id;
  });
  afterEach(() => vi.useRealTimers());

  it('adds books with defaults and the default reading goal; validates', async () => {
    expect(await b.createBook({ title: 'Peak' })).toMatchObject({ status: 'want' });
    await b.updateSettings({ readingGoalId: read });
    expect(await b.createBook({ title: 'Atomic Habits', status: 'reading', author: 'James Clear' })).toMatchObject({ goalId: read, startedDate: '2027-03-10' });
    expect((await b.createBook({ title: 'x', goalId: null })).goalId).toBeUndefined();
    await expect(b.createBook({ title: 'x', status: 'finished' } as never)).rejects.toEqual(code('VALIDATION'));
    await expect(b.createBook({ title: 'x', rating: 6 })).rejects.toEqual(code('VALIDATION'));
    await expect(b.createBook({ title: '' })).rejects.toEqual(code('VALIDATION'));
  });

  it('finishing adds +1 on its date; leaving finished, relinking or deleting keeps it in sync', async () => {
    const book = await b.createBook({ title: 'Peak', goalId: read });
    await expect(b.setBookStatus(book.id, 'finished', { date: '2027-03-11' })).rejects.toEqual(code('VALIDATION'));
    expect(await b.getBook(book.id)).toEqual(book);
    const done = await b.setBookStatus(book.id, 'finished', { date: '2027-03-01' });
    expect(done).toMatchObject({ status: 'finished', finishedDate: '2027-03-01' });
    expect((await sourced()).map((e) => [e.date, e.source])).toEqual([['2027-03-01', { type: 'book', id: book.id }]]);
    await b.updateBook(book.id, { finishedDate: '2027-03-05', rating: 5 });
    expect((await sourced()).map((e) => e.date)).toEqual(['2027-03-05']);
    await expect(b.deleteEntry((await sourced())[0]!.id)).rejects.toEqual(code('CONFLICT'));
    expect((await b.setBookStatus(book.id, 'reading')).finishedDate).toBeUndefined();
    expect(await sourced()).toEqual([]);
    await b.setBookStatus(book.id, 'finished');
    await b.deleteBook(book.id);
    expect(await b.listEntries(read)).toEqual([]);
  });

  it('sorts reading, want, finished; filters by status', async () => {
    await b.createBook({ title: 'Want' });
    const f = await b.createBook({ title: 'Done' });
    await b.setBookStatus(f.id, 'finished');
    await b.createBook({ title: 'Now', status: 'reading' });
    expect((await b.listBooks()).map((x) => x.title)).toEqual(['Now', 'Want', 'Done']);
    expect((await b.listBooks({ status: 'finished' })).map((x) => x.title)).toEqual(['Done']);
    await expect(b.updateBook(f.id, { finishedDate: '2027-01-01' })).resolves.toBeTruthy();
    const w = (await b.listBooks({ status: 'want' }))[0]!;
    await expect(b.updateBook(w.id, { finishedDate: '2027-01-01' })).rejects.toEqual(code('VALIDATION'));
  });

  it('deleting the goal unlinks books and the default; backups rebuild the +1s', async () => {
    await b.updateSettings({ readingGoalId: read });
    const book = await b.createBook({ title: 'Peak' });
    await b.setBookStatus(book.id, 'finished');
    const file = await b.exportData();
    const other = create();
    expect(await other.importData(file, { mode: 'replace' })).toMatchObject({ books: { imported: 1 } });
    expect((await other.exportData()).data).toEqual(file.data);
    await expect(b.updateGoal(read, { aggregation: 'latest' })).rejects.toEqual(code('CONFLICT'));
    await b.deleteGoal(read);
    expect((await b.getBook(book.id)).goalId).toBeUndefined();
    expect(await b.getSettings()).toEqual({});
  });

  it('demo: finished books count toward Read 24 books', async () => {
    await b.importData({ ...(await b.exportData()), data: createDemoData() }, { mode: 'replace' });
    expect(await b.getGoalProgress('goal_read')).toMatchObject({ current: 2 });
    expect((await b.listBooks()).map((x) => x.status)).toEqual(['reading', 'want', 'want', 'finished', 'finished']);
  });
});
