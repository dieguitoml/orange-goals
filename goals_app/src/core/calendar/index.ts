/** Pure rules for plans (calendar), their occurrences and daily priorities. Shared by both backends. */
import type { DailyPriorities, InboxItem, Plan, PlanInput, PlanOccurrence, PlanPatch, PlanState, PlanType, PriorityItem } from '../types';
import { contentFromThought } from '../content';
import { addDays, dayOfWeek, daysBetween, nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { createId } from '../utils/ids';
import { assertNotFutureSource } from '../links';
import { dailyPrioritiesSchema, localDateSchema, planInputSchema, planPatchSchema, planRangeSchema, planSchema, planStateSchema, prioritySlotSchema, priorityTextSchema } from '../validation';

/** Longest range `listPlans` expands at once. */
export const MAX_PLAN_RANGE_DAYS = 400;

export const planStateId = (planId: string, date: string) => `${planId}|${date}`;

function withoutNulls<T extends object>(record: T, patch: object): T {
  const out = { ...record } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function buildPlan(input: PlanInput): Plan {
  const parsed = planInputSchema.parse(input);
  const now = nowIso();
  return planSchema.parse({ type: 'plan', ...parsed, id: createId('plan'), createdAt: now, updatedAt: now });
}

export function patchPlan(plan: Plan, patch: PlanPatch): Plan {
  return planSchema.parse({ ...withoutNulls(plan, planPatchSchema.parse(patch)), updatedAt: nowIso() });
}

export function occursOn(plan: Plan, date: string): boolean {
  if (!plan.repeat) return date === plan.date;
  if (date < plan.date || (plan.repeat.until && date > plan.repeat.until)) return false;
  return plan.repeat.weekdays.includes(dayOfWeek(date));
}

const byTime = (a: PlanOccurrence, b: PlanOccurrence) =>
  a.date.localeCompare(b.date) || (a.plan.time ?? '').localeCompare(b.plan.time ?? '') || a.plan.title.localeCompare(b.plan.title) || a.plan.id.localeCompare(b.plan.id);

/**
 * Occurrences in [start, end], sorted by date then time (untimed first). Past occurrences that were
 * ticked but dropped out of a changed schedule stay visible as history.
 */
export function expandPlans(plans: Plan[], states: PlanState[], start: string, end: string): PlanOccurrence[] {
  const range = planRangeSchema.parse({ start, end });
  if (range.start > range.end) return [];
  if (daysBetween(range.start, range.end) > MAX_PLAN_RANGE_DAYS) throw new DataError('VALIDATION', `Ask for at most ${MAX_PLAN_RANGE_DAYS} days at once`);
  const stateOf = new Map(states.map((s) => [s.id, s]));
  const out: PlanOccurrence[] = [];
  for (const plan of plans) {
    const seen = new Set<string>();
    const first = plan.date > range.start ? plan.date : range.start;
    const last = plan.repeat ? (plan.repeat.until && plan.repeat.until < range.end ? plan.repeat.until : range.end) : plan.date < range.end ? plan.date : range.end;
    for (let d = first; d <= last; d = addDays(d, 1)) {
      if (!occursOn(plan, d)) continue;
      const s = stateOf.get(planStateId(plan.id, d));
      seen.add(d);
      out.push({ plan, date: d, done: !!s?.doneAt, skipped: !!s?.skipped });
    }
    for (const s of states) {
      if (s.planId === plan.id && s.doneAt && !seen.has(s.date) && s.date >= range.start && s.date <= range.end) out.push({ plan, date: s.date, done: true, skipped: false });
    }
  }
  return out.sort(byTime);
}

function requireOccurrence(plan: Plan, date: string, state: PlanState | undefined): void {
  localDateSchema.parse(date);
  if (!occursOn(plan, date) && !state?.doneAt) throw new DataError('VALIDATION', `"${plan.title}" isn't planned on ${date}`);
}

/** Done ⇄ not done. Ticking clears a skip. Never in the future. */
export function toggleDone(plan: Plan, date: string, state: PlanState | undefined): PlanState {
  requireOccurrence(plan, date, state);
  if (!state?.doneAt) assertNotFutureSource(date);
  const { doneAt, skipped: _s, ...rest } = state ?? { id: planStateId(plan.id, date), planId: plan.id, date };
  return planStateSchema.parse(doneAt ? rest : { ...rest, doneAt: nowIso() });
}

/** Skip / unskip an occurrence (skipping clears done). */
export function setSkipped(plan: Plan, date: string, state: PlanState | undefined, skipped: boolean): PlanState {
  requireOccurrence(plan, date, state);
  const { doneAt: _d, skipped: _s, ...rest } = state ?? { id: planStateId(plan.id, date), planId: plan.id, date };
  return planStateSchema.parse(skipped ? { ...rest, skipped: true } : rest);
}

/** A state with nothing set is not stored. */
export const isEmptyState = (s: PlanState) => !s.doneAt && !s.skipped;

/**
 * After a schedule change: states of future dates that no longer occur are dropped (with their
 * entries); past ones are kept as history.
 */
export function droppedStates(plan: Plan, states: PlanState[]): PlanState[] {
  const now = today();
  return states.filter((s) => s.planId === plan.id && s.date > now && !occursOn(plan, s.date));
}

// ---- Priorities ----

export const emptyPriorities = (date: string): DailyPriorities => ({ date, slots: [null, null, null] });

export function setPrioritySlot(day: DailyPriorities, slot: number, text: string | null): DailyPriorities {
  const i = prioritySlotSchema.parse(slot);
  const slots = [...day.slots];
  if (text === null) slots[i] = null;
  else {
    const value = priorityTextSchema.parse(text);
    const current = slots[i];
    slots[i] = current ? { ...current, text: value } : { id: createId('prio'), text: value };
  }
  return dailyPrioritiesSchema.parse({ ...day, slots });
}

export function togglePrioritySlot(day: DailyPriorities, slot: number): DailyPriorities {
  const i = prioritySlotSchema.parse(slot);
  const item = day.slots[i];
  if (!item) throw new DataError('NOT_FOUND', `No priority in slot ${i + 1} on ${day.date}`);
  const { doneAt, ...rest } = item;
  const slots = [...day.slots];
  slots[i] = doneAt ? rest : { ...rest, doneAt: nowIso() };
  return dailyPrioritiesSchema.parse({ ...day, slots });
}

export function firstFreeSlot(day: DailyPriorities): number {
  const i = day.slots.findIndex((s) => s === null);
  if (i < 0) throw new DataError('CONFLICT', `${day.date} already has three priorities`);
  return i;
}

export const undone = (day: DailyPriorities | undefined): PriorityItem[] => (day?.slots ?? []).filter((s): s is PriorityItem => !!s && !s.doneAt);

/** Plan input for a captured thought: the first line is the title, longer text goes into the note. */
export function planFromThought(thought: InboxItem, at: { date: string; time?: string; type?: PlanType }): PlanInput {
  const { title, notes } = contentFromThought(thought, {});
  return { title, ...(notes ? { note: notes } : {}), date: at.date, ...(at.time ? { time: at.time } : {}), ...(at.type ? { type: at.type } : {}) };
}

/** Text for a priority slot from a captured thought (first line, max 200 chars). */
export const priorityFromThought = (thought: InboxItem): string => contentFromThought(thought, {}).title;
