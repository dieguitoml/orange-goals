/** Pure rules for the shared income and expenses. Amounts are whole cents, so sums are exact. */
import { MOVEMENT_CATEGORIES, type AppSettings, type MoneySummary, type Movement, type MovementInput, type MovementPatch } from '../types';
import { nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { createId } from '../utils/ids';
import { movementInputSchema, movementPatchSchema, movementSchema } from '../validation';

function requireCategory({ type, category }: Movement): void {
  if (!(MOVEMENT_CATEGORIES[type] as readonly string[]).includes(category)) {
    throw new DataError('VALIDATION', `"${category}" is not a category for this type`, ['category: Choose a category']);
  }
}

export function buildMovement(input: MovementInput, settings: AppSettings): Movement {
  const { author = settings.me, date = today(), ...rest } = movementInputSchema.parse(input);
  const now = nowIso();
  const movement = movementSchema.parse({ ...rest, date, ...(author ? { author } : {}), id: createId('movement'), createdAt: now, updatedAt: now });
  requireCategory(movement);
  return movement;
}

export function patchMovement(item: Movement, patch: MovementPatch): Movement {
  const changes = Object.fromEntries(Object.entries(movementPatchSchema.parse(patch)).filter(([, v]) => v !== undefined));
  const next = movementSchema.parse(Object.fromEntries(Object.entries({ ...item, ...changes, updatedAt: nowIso() }).filter(([, v]) => v !== null)));
  // A category from a newer version survives edits to anything else.
  if (next.type !== item.type || next.category !== item.category) requireCategory(next);
  return next;
}

/** Latest day first; within a day, the last one added first. */
export const sortMovements = (items: readonly Movement[]): Movement[] =>
  [...items].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

/** Totals of the given movements. `period` is the start of a date: `2027` or `2027-03`. */
export function summarizeMoney(items: readonly Movement[], period = ''): MoneySummary {
  const totals = { income: 0, expense: 0 };
  const byCategory = new Map<string, number>();
  for (const m of items) {
    if (!m.date.startsWith(period)) continue;
    totals[m.type] += m.amount;
    if (m.type === 'expense') byCategory.set(m.category, (byCategory.get(m.category) ?? 0) + m.amount);
  }
  return {
    ...totals,
    balance: totals.income - totals.expense,
    byCategory: [...byCategory].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category)),
  };
}
