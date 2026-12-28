/**
 * Pure rules for sharing the content board, research and money with someone else.
 *
 * Each device keeps its own data and mirrors part of it in a shared space. For every record there
 * are three versions: the local one, the shared one, and the base (what both were when they last
 * matched). Comparing them tells who changed what, so edits to different fields of the same card
 * are both kept.
 */
import type { z } from 'zod';
import { contentSchema, movementSchema, researchSchema } from '../validation';

/**
 * The content board, the research notes, and income and expenses. The calendar was shared at first, so spaces may still hold `plans` and
 * `planStates`; they are ignored, never deleted: a device with that older version would take it as
 * a deletion and remove its own plans.
 */
export const SHARED_TABLES = ['content', 'research', 'movements'] as const;
export type SharedTable = (typeof SHARED_TABLES)[number];

export type Rec = Record<string, unknown> & { id: string };
/** The shared fields of a record: everything except its id and what stays private. */
export type Fields = Record<string, unknown>;

/** Goals are not shared, so which goal a card counts toward stays on each device. */
const PRIVATE_FIELDS = ['goalId'];

const SCHEMAS: Record<SharedTable, z.ZodType & { shape: Record<string, unknown> }> = { content: contentSchema, research: researchSchema, movements: movementSchema };

/** Fields that only make sense together: the most recent edit wins for the whole group. */
const GROUPS: Record<SharedTable, string[][]> = {
  content: [['stage', 'postedDate', 'order']],
  research: [],
  movements: [['type', 'category']],
};

const fieldNames = (table: SharedTable): string[] => Object.keys(SCHEMAS[table].shape).filter((f) => f !== 'id' && !PRIVATE_FIELDS.includes(f));

/** Units that are compared and merged as a whole. `updatedAt` is handled apart. */
const units = (table: SharedTable): string[][] => {
  const grouped = new Set(GROUPS[table].flat());
  return [...GROUPS[table], ...fieldNames(table).flatMap((f) => (grouped.has(f) || f === 'updatedAt' ? [] : [[f]]))];
};

export function sharedFields(table: SharedTable, record: object): Fields {
  const r = record as Fields;
  return Object.fromEntries(fieldNames(table).flatMap((f) => (r[f] === undefined ? [] : [[f, r[f]]])));
}

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const keys = (o: object) => Object.keys(o).filter((k) => (o as Fields)[k] !== undefined);
  const ka = keys(a);
  return ka.length === keys(b).length && ka.every((k) => same((a as Fields)[k], (b as Fields)[k]));
}
export const sameFields = (a: Fields, b: Fields): boolean => same(a, b);

/** A record this version of the app understands. Others (from a newer version) are left alone. */
export const isReadable = (table: SharedTable, id: string, fields: Fields): boolean => SCHEMAS[table].safeParse({ ...fields, id }).success;

/**
 * Three-way merge. `base` is undefined when the two sides never matched. When both changed the same
 * thing, the most recently updated side wins, or `local` always with `preferLocal`.
 */
export function merge(table: SharedTable, base: Fields | undefined, local: Fields, shared: Fields, preferLocal = false): Fields {
  const time = (f: Fields) => (typeof f.updatedAt === 'string' ? Date.parse(f.updatedAt) : 0);
  const localWins = preferLocal || time(local) > time(shared);
  const out: Fields = {};
  for (const unit of units(table)) {
    const pick = (f: Fields) => Object.fromEntries(unit.map((k) => [k, f[k]]));
    const [b, l, s] = [base && pick(base), pick(local), pick(shared)];
    const localChanged = !b || !same(l, b);
    const sharedChanged = !b || !same(s, b);
    Object.assign(out, localChanged && (!sharedChanged || localWins) ? l : s);
  }
  const latest = time(local) > time(shared) ? local.updatedAt : shared.updatedAt;
  if (latest !== undefined) out.updatedAt = latest;
  const merged = sharedFields(table, out);
  return merged;
}

/** Fields to write on `from` to turn it into `to`; `undefined` removes one. Whole groups travel together. */
export function changedFields(table: SharedTable, from: Fields, to: Fields): Fields {
  const out: Fields = {};
  for (const unit of [...units(table), ['updatedAt']]) {
    if (unit.some((f) => !same(from[f], to[f]))) for (const f of unit) if (from[f] !== undefined || to[f] !== undefined) out[f] = to[f];
  }
  return out;
}

export interface PushPlan {
  add: { id: string; fields: Fields }[];
  update: { id: string; changes: Fields }[];
  remove: string[];
  /** The shared space after this push. */
  after: Map<string, Fields>;
}

/** What this device has to send. Deleting wins over a simultaneous edit. */
export function planPush(table: SharedTable, local: Map<string, Fields>, base: Map<string, Fields>, shared: Map<string, Fields>): PushPlan {
  const plan: PushPlan = { add: [], update: [], remove: [], after: new Map(shared) };
  for (const [id, l] of local) {
    const s = shared.get(id);
    if (!s) {
      if (base.has(id)) continue; // deleted by the other side
      plan.add.push({ id, fields: l });
      plan.after.set(id, l);
      continue;
    }
    const merged = merge(table, base.get(id), l, s);
    const changes = changedFields(table, s, merged);
    if (Object.keys(changes).length) plan.update.push({ id, changes });
    plan.after.set(id, merged);
  }
  for (const id of base.keys()) {
    if (!local.has(id) && shared.has(id)) {
      plan.remove.push(id);
      plan.after.delete(id);
    }
  }
  return plan;
}

/**
 * What to write locally, once the push is done. `before` is the local data the push was planned
 * with, `now` the current one: anything edited in between is kept and goes out in the next round.
 */
export function planPull(
  table: SharedTable,
  before: Map<string, Fields>,
  now: Map<string, Fields>,
  shared: Map<string, Fields>,
): { put: { id: string; fields: Fields }[]; remove: string[] } {
  const put: { id: string; fields: Fields }[] = [];
  const remove: string[] = [];
  for (const [id, s] of shared) {
    const [was, is] = [before.get(id), now.get(id)];
    if (!is) {
      if (!was) put.push({ id, fields: s });
      continue; // deleted here in the meantime
    }
    const merged = merge(table, was, is, s, true);
    if (!sameFields(merged, is)) put.push({ id, fields: isReadable(table, id, merged) ? merged : s });
  }
  for (const id of now.keys()) if (before.has(id) && !shared.has(id)) remove.push(id);
  return { put, remove };
}
