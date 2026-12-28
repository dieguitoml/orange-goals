import { beforeEach, describe, expect, it } from 'vitest';
import type { GoalsBackend } from '../api';
import { summarizeMoney } from '../core/money';
import { today } from '../core/utils/dates';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createMemoryBackend } from '../mock/memoryBackend';

let n = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`money_${n++}`))],
  ['memory', () => createMemoryBackend(null)],
];

describe.each(implementations)('money contract: %s', (_name, create) => {
  let b: GoalsBackend;
  const invalid = expect.objectContaining({ name: 'DataError', code: 'VALIDATION' });
  beforeEach(async () => {
    b = create();
    await b.initializeApp();
  });

  it('adds with defaults, edits, clears and deletes', async () => {
    await b.updateSettings({ me: 'Ana' });
    const m = await b.createMovement({ type: 'expense', amount: 1250, category: 'groceries', note: 'Mercado' });
    expect(m).toMatchObject({ author: 'Ana', date: today() });
    const edited = await b.updateMovement(m.id, { note: null, amount: 1300, author: 'Bea' });
    expect(edited).toMatchObject({ amount: 1300, author: 'Bea', category: 'groceries' });
    expect(edited).not.toHaveProperty('note');
    await b.deleteMovement(m.id);
    expect(await b.listMovements()).toEqual([]);
    await expect(b.deleteMovement(m.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses wrong amounts, dates and categories', async () => {
    const ok = { type: 'expense', amount: 100, category: 'home' } as const;
    for (const wrong of [{ amount: 0 }, { amount: -5 }, { amount: 1.5 }, { amount: NaN }, { category: 'salary' }, { category: '' }, { date: '2027-02-30' }]) {
      await expect(b.createMovement({ ...ok, ...wrong })).rejects.toEqual(invalid);
    }
    const m = await b.createMovement(ok);
    await expect(b.updateMovement(m.id, { type: 'income' })).rejects.toEqual(invalid);
    expect(await b.updateMovement(m.id, { type: 'income', category: 'salary' })).toMatchObject({ type: 'income' });
  });

  it('lists the latest day first and adds up exactly', async () => {
    await b.createMovement({ type: 'income', amount: 200_000, category: 'salary', date: '2027-03-01' });
    await b.createMovement({ type: 'expense', amount: 10, category: 'home', date: '2027-03-31' });
    await b.createMovement({ type: 'expense', amount: 20, category: 'leisure', date: '2027-03-15' });
    await b.createMovement({ type: 'expense', amount: 5, category: 'home', date: '2027-04-01' });
    const all = await b.listMovements();
    expect(all.map((m) => m.date)).toEqual(['2027-04-01', '2027-03-31', '2027-03-15', '2027-03-01']);
    expect(summarizeMoney(all, '2027-03')).toEqual({ income: 200_000, expense: 30, balance: 199_970, byCategory: [{ category: 'leisure', amount: 20 }, { category: 'home', amount: 10 }] });
    expect(summarizeMoney(all, '2027').expense).toBe(35);
    expect(summarizeMoney(all, '2026')).toEqual({ income: 0, expense: 0, balance: 0, byCategory: [] });
  });

  it('travels in backups', async () => {
    await b.createMovement({ type: 'income', amount: 1, category: 'other' });
    const other = create();
    await other.initializeApp();
    expect(await other.importData(await b.exportData(), { mode: 'merge' })).toMatchObject({ movements: { imported: 1 } });
    expect(await other.listMovements()).toEqual(await b.listMovements());
    await other.importData({ ...(await b.exportData()), data: { ...(await b.exportData()).data, movements: undefined } }, { mode: 'replace' });
    expect(await other.listMovements()).toEqual([]);
  });
});
