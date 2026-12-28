/** Keeps this device's content board, research and money equal to the shared space. Rules in core/sync. */
import type { Dexie, Table } from 'dexie';
import { reconcileSources } from '../core/links';
import { isReadable, planPull, planPush, sameFields, SHARED_TABLES, sharedFields, type Fields, type Rec, type SharedTable } from '../core/sync';
import type { GoalsDB } from '../data/database';

export interface SharedRow extends Rec {
  /** Unique across spaces: the same card may be in several over time. */
  key: string;
  realmId: string;
  /**
   * What the row is; none for a content card. Everything lives in the shared `content` table, the
   * one that people already sharing may write to: a table of its own would need a new permission,
   * and until it was given their notes would be rejected. Older versions skip rows they can't read.
   */
  kind?: string;
}

const kindOf = (t: SharedTable) => (t === 'content' ? undefined : t);

/** The part of the shared database the mirror needs (a plain Dexie database in tests). */
export type SharedStore = Dexie & { content: Table<SharedRow, string> };

export const SHARING_META_KEY = 'sharing';
export interface SharingMeta {
  realmId: string;
}

export const sharedKey = (realmId: string, id: string) => `gs_${realmId}_${id}`;

type ByTable<T> = Record<SharedTable, T>;
const eachTable = async <T>(fn: (t: SharedTable) => Promise<T>): Promise<ByTable<T>> => {
  const out = {} as ByTable<T>;
  for (const t of SHARED_TABLES) out[t] = await fn(t);
  return out;
};

const localTable = (db: GoalsDB, t: SharedTable) => db[t] as unknown as Table<Rec, string>;
const readLocal = async (db: GoalsDB, t: SharedTable) => new Map((await localTable(db, t).toArray()).map((r) => [r.id, sharedFields(t, r)]));
const isCurrent = async (db: GoalsDB, realmId: string) => ((await db.meta.get(SHARING_META_KEY))?.value as SharingMeta | undefined)?.realmId === realmId;

export type MirrorResult = 'gone' | 'unchanged' | 'changed';

/**
 * One round: send local changes, then bring in the others'. Safe to repeat or to interrupt at any
 * point. `hasAccess` runs in the same transaction as the read: without access the shared space
 * looks empty, which must never be taken for "everything was deleted".
 */
export async function mirror(db: GoalsDB, shared: SharedStore, realmId: string, hasAccess: () => Promise<boolean>): Promise<MirrorResult> {
  const before = await db.transaction('r', [...SHARED_TABLES.map((t) => localTable(db, t)), db.syncBase, db.meta], async () => {
    if (!(await isCurrent(db, realmId))) return null;
    return {
      local: await eachTable((t) => readLocal(db, t)),
      base: await eachTable(async (t) => new Map((await db.syncBase.where('table').equals(t).toArray()).map((b) => [b.id, b.fields]))),
    };
  });
  if (!before) return 'gone';

  // `$syncState` tells what we have access to; the add-on adds its other internal tables itself.
  const scope = shared.tables.filter((t) => !t.name.startsWith('$') || t.name === '$syncState');
  const after = await shared.transaction('rw', scope, async () => {
    if (!(await hasAccess())) return null;
    const rows = await shared.content.where('realmId').equals(realmId).toArray();
    return eachTable(async (t) => {
      const space = new Map<string, Fields>();
      const skipped = new Set<string>();
      for (const row of rows) {
        if (row.kind !== kindOf(t)) continue;
        const fields = sharedFields(t, row);
        if (isReadable(t, row.id, fields)) space.set(row.id, fields);
        else skipped.add(row.id);
      }
      const known = (m: Map<string, Fields>) => new Map([...m].filter(([id]) => !skipped.has(id)));
      const push = planPush(t, known(before.local[t]), known(before.base[t]), space);
      if (push.add.length) await shared.content.bulkPut(push.add.map(({ id, fields }) => ({ ...fields, id, key: sharedKey(realmId, id), realmId, ...(kindOf(t) ? { kind: kindOf(t) } : {}) })));
      for (const { id, changes } of push.update) await shared.content.update(sharedKey(realmId, id), changes);
      if (push.remove.length) await shared.content.bulkDelete(push.remove.map((id) => sharedKey(realmId, id)));
      return { space: push.after, skipped };
    });
  });
  if (!after) return 'gone';

  return db.transaction('rw', db.tables, async () => {
    if (!(await isCurrent(db, realmId))) return 'gone';
    let changed = false;
    for (const t of SHARED_TABLES) {
      const { space, skipped } = after[t];
      const visible = (m: Map<string, Fields>) => new Map([...m].filter(([id]) => !skipped.has(id)));
      const { put, remove } = planPull(t, visible(before.local[t]), visible(await readLocal(db, t)), space);
      for (const { id, fields } of put) {
        const goalId = (await localTable(db, t).get(id))?.goalId;
        await localTable(db, t).put({ ...fields, id, ...(goalId ? { goalId } : {}) });
      }
      await localTable(db, t).bulkDelete(remove);
      changed ||= put.length + remove.length > 0;

      const base = before.base[t];
      const stale = [...base.keys()].filter((id) => !space.has(id) && !skipped.has(id));
      const fresh = [...space].filter(([id, fields]) => !base.has(id) || !sameFields(base.get(id)!, fields));
      await db.syncBase.bulkDelete(stale.map((id) => [t, id] as [string, string]));
      await db.syncBase.bulkPut(fresh.map(([id, fields]) => ({ table: t, id, fields })));
    }
    if (changed) await rebuildLinks(db);
    return changed ? 'changed' : 'unchanged';
  });
}

/** Someone else may have posted a card that counts toward a goal of ours, or deleted one that a plan opens. */
async function rebuildLinks(db: GoalsDB): Promise<void> {
  const current = {
    areas: [],
    goals: await db.goals.toArray(),
    entries: await db.entries.toArray(),
    content: await db.content.toArray(),
    plans: await db.plans.toArray(),
    planStates: await db.planStates.toArray(),
    books: await db.books.toArray(),
  };
  const next = reconcileSources(current);
  const save = async <T extends { id: string }>(table: Table<T, string>, from: T[], to: T[] = []) => {
    const old = new Map(from.map((x) => [x.id, x]));
    const kept = new Set(to.map((x) => x.id));
    await table.bulkDelete(from.filter((x) => !kept.has(x.id)).map((x) => x.id));
    await table.bulkPut(to.filter((x) => !old.has(x.id) || !sameFields({ ...old.get(x.id)! }, { ...x })));
  };
  await save(db.entries, current.entries, next.entries);
  await save(db.content, current.content, next.content);
  await save(db.plans, current.plans, next.plans);
  await save(db.planStates, current.planStates, next.planStates);
}

/** Starts (or restarts) mirroring a space; the first round combines both sides. */
export const connectMirror = (db: GoalsDB, realmId: string) =>
  db.transaction('rw', db.meta, db.syncBase, async () => {
    await db.syncBase.clear();
    await db.meta.put({ key: SHARING_META_KEY, value: { realmId } satisfies SharingMeta });
  });

/** Stops mirroring. Everything stays on this device. */
export const disconnectMirror = (db: GoalsDB) =>
  db.transaction('rw', db.meta, db.syncBase, async () => {
    await db.syncBase.clear();
    await db.meta.delete(SHARING_META_KEY);
  });
