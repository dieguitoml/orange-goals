/**
 * Pure create/patch rules, shared by the IndexedDB and the in-memory backends so that they
 * cannot disagree. Nothing here touches storage; invalid data throws a ZodError or DataError.
 */
import { DEFAULT_DEADLINE } from '../constants';
import type {
  Area,
  AreaInput,
  AreaPatch,
  EntryInput,
  EntryPatch,
  Goal,
  GoalInput,
  HabitGoal,
  GoalPatch,
  Milestone,
  MilestoneGoal,
  MilestoneInput,
  MilestonePatch,
  NumericGoal,
  ProgressEntry,
} from '../types';
import { compareLocalDates, nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { createId } from '../utils/ids';
import {
  areaInputSchema,
  areaPatchSchema,
  areaSchema,
  entryInputSchema,
  entryPatchSchema,
  entrySchema,
  goalInputSchema,
  goalPatchSchemas,
  goalSchema,
  localDateSchema,
  milestoneInputSchema,
  milestonePatchSchema,
} from '../validation';

/** Applies a patch: `undefined` keeps the current value, `null` removes the field. */
function applyPatch<T extends object>(record: T, patch: object): T {
  const out = { ...record } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else if (value !== undefined) out[key] = value;
  }
  return out as T;
}

export function requireFound<T>(record: T | undefined, what: string, id: string): T {
  if (record === undefined) throw new DataError('NOT_FOUND', `${what} "${id}" does not exist`);
  return record;
}

export function requireNumeric(goal: Goal): NumericGoal {
  if (goal.kind === 'habit') throw new DataError('VALIDATION', `"${goal.title}" is a habit: use checkIn instead`);
  if (goal.kind !== 'numeric') throw new DataError('VALIDATION', `"${goal.title}" is a milestone goal: it has no numeric entries`);
  return goal;
}

/** Goals that have entries: numeric values or habit check-ins. */
export function requireEntryGoal(goal: Goal): NumericGoal | HabitGoal {
  if (goal.kind === 'milestone') throw new DataError('VALIDATION', `"${goal.title}" is a milestone goal: it has no entries`);
  return goal;
}

export function requireHabit(goal: Goal): HabitGoal {
  if (goal.kind !== 'habit') throw new DataError('VALIDATION', `"${goal.title}" is not a habit`);
  return goal;
}

export function requireMilestoneGoal(goal: Goal): MilestoneGoal {
  if (goal.kind !== 'milestone') throw new DataError('VALIDATION', `"${goal.title}" is a ${goal.kind} goal: it has no milestones`);
  return goal;
}

// ---- Areas ----

export const sortAreas = (areas: Area[]): Area[] => [...areas].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

export function buildArea(input: AreaInput, existing: Area[]): Area {
  const parsed = areaInputSchema.parse(input);
  const order = parsed.order ?? Math.max(-1, ...existing.map((a) => a.order)) + 1;
  return { ...parsed, id: createId('area'), order };
}

export function patchArea(area: Area, patch: AreaPatch): Area {
  return areaSchema.parse(applyPatch(area, areaPatchSchema.parse(patch)));
}

export function assertAreaEmpty(area: Area, goalCount: number): void {
  if (goalCount > 0) throw new DataError('CONFLICT', `"${area.name}" still has ${goalCount} goal(s), archived ones included. Move or delete them first`);
}

// ---- Goals ----

export const sortGoals = (goals: Goal[]): Goal[] =>
  [...goals].sort((a, b) => compareLocalDates(a.deadline, b.deadline) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));

function defaultDeadline(startDate: string): string {
  return startDate > DEFAULT_DEADLINE ? `${startDate.slice(0, 4)}-12-31` : DEFAULT_DEADLINE;
}

export function buildGoal(input: GoalInput): Goal {
  const parsed = goalInputSchema.parse(input);
  const startDate = parsed.startDate ?? today();
  const now = nowIso();
  const shared = {
    id: createId('goal'),
    startDate,
    deadline: parsed.deadline ?? defaultDeadline(startDate),
    status: 'active' as const,
    createdAt: now,
    updatedAt: now,
  };
  return goalSchema.parse(
    parsed.kind === 'milestone' ? { ...parsed, ...shared, milestones: parsed.milestones.map(buildMilestone) } : { ...parsed, ...shared },
  );
}

export function patchGoal(goal: Goal, patch: GoalPatch): Goal {
  return goalSchema.parse({ ...applyPatch(goal, goalPatchSchemas[goal.kind].parse(patch)), updatedAt: nowIso() });
}

// ---- Entries ----

/** Chronological; entries of the same day in the order they were logged. */
export const sortEntries = (entries: ProgressEntry[]): ProgressEntry[] =>
  [...entries].sort((a, b) => compareLocalDates(a.date, b.date) || a.loggedAt.localeCompare(b.loggedAt) || a.id.localeCompare(b.id));

function assertNotFuture(date: string): void {
  if (date > today()) throw new DataError('VALIDATION', `Progress cannot be logged in the future (${date})`);
}

/**
 * A habit check-in for `date` (default today): value 1, at most one per day.
 * `existing` are the habit's entries.
 */
export function buildCheckIn(goal: Goal, date: string | undefined, existing: ProgressEntry[]): ProgressEntry {
  const habit = requireHabit(goal);
  const day = localDateSchema.parse(date ?? today());
  assertNotFuture(day);
  if (existing.some((e) => e.date === day)) throw new DataError('CONFLICT', `"${habit.title}" is already checked in on ${day}`);
  return entrySchema.parse({ id: createId('entry'), goalId: habit.id, date: day, value: 1, loggedAt: nowIso() });
}

/** `existing` are the goal's entries; needed so that two logs in the same millisecond keep their order. */
export function buildEntry(goal: Goal, input: EntryInput, existing: ProgressEntry[]): ProgressEntry {
  requireNumeric(goal);
  const { date = today(), value, note } = entryInputSchema.parse(input);
  assertNotFuture(date);
  const lastLogged = Math.max(0, ...existing.filter((e) => e.date === date).map((e) => Date.parse(e.loggedAt)));
  const loggedAt = new Date(Math.max(Date.now(), lastLogged + 1)).toISOString();
  return entrySchema.parse({ id: createId('entry'), goalId: goal.id, date, value, ...(note ? { note } : {}), loggedAt });
}

export function patchEntry(entry: ProgressEntry, patch: EntryPatch): ProgressEntry {
  const parsed = entryPatchSchema.parse(patch);
  if (parsed.date) assertNotFuture(parsed.date);
  return entrySchema.parse(applyPatch(entry, parsed));
}

// ---- Milestones ----

function buildMilestone(input: MilestoneInput, order: number): Milestone {
  return { ...milestoneInputSchema.parse(input), id: createId('ms'), order };
}

function withMilestones(goal: MilestoneGoal, milestones: Milestone[]): MilestoneGoal {
  const ordered = milestones.map((m, order) => ({ ...m, order }));
  return requireMilestoneGoal(goalSchema.parse({ ...goal, milestones: ordered, updatedAt: nowIso() }));
}

function changeMilestone(goal: MilestoneGoal, id: string, change: (m: Milestone) => Milestone): MilestoneGoal {
  requireFound(goal.milestones.find((m) => m.id === id), 'Milestone', id);
  return withMilestones(goal, goal.milestones.map((m) => (m.id === id ? change(m) : m)));
}

export function addMilestoneTo(goal: MilestoneGoal, input: MilestoneInput): MilestoneGoal {
  return withMilestones(goal, [...goal.milestones, buildMilestone(input, goal.milestones.length)]);
}

export function patchMilestone(goal: MilestoneGoal, id: string, patch: MilestonePatch): MilestoneGoal {
  const parsed = milestonePatchSchema.parse(patch);
  return changeMilestone(goal, id, (m) => applyPatch(m, parsed));
}

export function toggleMilestoneIn(goal: MilestoneGoal, id: string): MilestoneGoal {
  return changeMilestone(goal, id, ({ doneAt, ...m }) => (doneAt ? m : { ...m, doneAt: nowIso() }));
}

export function reorderMilestonesIn(goal: MilestoneGoal, orderedIds: string[]): MilestoneGoal {
  const byId = new Map(goal.milestones.map((m) => [m.id, m]));
  const ordered = orderedIds.flatMap((id) => byId.get(id) ?? []);
  if (orderedIds.length !== byId.size || new Set(ordered).size !== byId.size) {
    throw new DataError('VALIDATION', 'The new order must contain every milestone of the goal exactly once');
  }
  return withMilestones(goal, ordered);
}

export function removeMilestoneFrom(goal: MilestoneGoal, id: string): MilestoneGoal {
  requireFound(goal.milestones.find((m) => m.id === id), 'Milestone', id);
  return withMilestones(goal, goal.milestones.filter((m) => m.id !== id));
}
