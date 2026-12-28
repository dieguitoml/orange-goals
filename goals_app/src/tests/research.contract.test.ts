import { beforeEach, describe, expect, it } from 'vitest';
import type { GoalsBackend } from '../api';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createMemoryBackend } from '../mock/memoryBackend';

let n = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`research_${n++}`))],
  ['memory', () => createMemoryBackend(null)],
];

describe.each(implementations)('research contract: %s', (_name, create) => {
  let b: GoalsBackend;
  const invalid = expect.objectContaining({ name: 'DataError', code: 'VALIDATION' });
  beforeEach(async () => {
    b = create();
    await b.initializeApp();
  });

  it('adds, signs, edits, clears and deletes', async () => {
    await b.updateSettings({ me: 'Ana' });
    const r = await b.createResearch({ title: 'Ganchos', body: '# Hola' });
    expect(r.author).toBe('Ana');
    const edited = await b.updateResearch(r.id, { body: null, link: 'https://claude.ai/x' });
    expect(edited).toMatchObject({ title: 'Ganchos', link: 'https://claude.ai/x' });
    expect(edited).not.toHaveProperty('body');
    await b.deleteResearch(r.id);
    expect(await b.listResearch()).toEqual([]);
    await expect(b.deleteResearch(r.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses unsafe links and texts that are too long', async () => {
    await expect(b.createResearch({ title: 'x', link: 'javascript:alert(1)' })).rejects.toEqual(invalid);
    await expect(b.createResearch({ title: 'x', link: 'claude' })).rejects.toEqual(invalid);
    await expect(b.createResearch({ title: 'x', link: 'https://not a link' })).rejects.toEqual(invalid);
    await expect(b.createResearch({ title: 'x', body: 'a'.repeat(30_001) })).rejects.toEqual(invalid);
    await expect(b.createResearch({ title: '' })).rejects.toEqual(invalid);
  });

  it('travels in backups', async () => {
    await b.createResearch({ title: 'Ganchos', body: 'x' });
    const other = create();
    await other.initializeApp();
    expect(await other.importData(await b.exportData(), { mode: 'merge' })).toMatchObject({ research: { imported: 1 } });
    expect(await other.listResearch()).toEqual(await b.listResearch());
  });
});
