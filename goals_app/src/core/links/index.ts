/**
 * "X counts toward a goal" (design: approach A). A source event (card posted, later: plan ticked,
 * book finished) owns exactly one entry on its linked goal. The entry id is derived from the
 * source, so syncing and rebuilding are idempotent. Pure: backends load, call, and save.
 */
import type { BackupData, Book, ContentItem, EntrySource, Goal, LocalDate, Plan, PlanState, ProgressEntry } from '../types';
import { nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { entrySchema } from '../validation';

export const sourcedEntryId = (s: EntrySource): string => `src_${s.type}_${s.id}${s.date ? `_${s.date}` : ''}`;

/** Goals a source may count toward: numeric goals that add up, and habits (as a check-in). */
export function isLinkable(goal: Goal): boolean {
  return goal.kind === 'habit' || (goal.kind === 'numeric' && goal.aggregation === 'sum');
}

export function requireLinkable(goal: Goal): Goal {
  if (!isLinkable(goal)) {
    throw new DataError('VALIDATION', `"${goal.title}" can't be linked: only habits and numeric goals that add up as you go can count automatically`);
  }
  return goal;
}

/** Hand edits/deletes must not touch entries owned by a source. */
export function requireManualEntry(entry: ProgressEntry): ProgressEntry {
  if (entry.source) {
    const from = { content: 'the content card', plan: 'the plan', book: 'the book' }[entry.source.type];
    throw new DataError('CONFLICT', `This entry was added automatically. Undo it from ${from} instead`);
  }
  return entry;
}

export function assertNotFutureSource(date: LocalDate): void {
  if (date > today()) throw new DataError('VALIDATION', `The date can't be in the future (${date})`);
}

/** What the source currently wants on its goal: a +1 on `date`, or nothing. */
export interface SourceWant {
  goalId: string;
  date: LocalDate;
}

export const contentWant = (c: ContentItem): SourceWant | null =>
  c.stage === 'posted' && c.goalId && c.postedDate ? { goalId: c.goalId, date: c.postedDate } : null;

export const bookWant = (b: Book): SourceWant | null => (b.status === 'finished' && b.goalId && b.finishedDate ? { goalId: b.goalId, date: b.finishedDate } : null);

/** A ticked occurrence of a linked plan counts on its date. */
export const planWant = (plan: Plan, state: PlanState | undefined): SourceWant | null =>
  plan.goalId && state?.doneAt ? { goalId: plan.goalId, date: state.date } : null;

export const planSource = (state: { planId: string; date: LocalDate }): EntrySource => ({ type: 'plan', id: state.planId, date: state.date });

/**
 * Brings a source's entry in line with what it wants. `current` is the stored entry with the
 * source's id (if any); `goalEntries` are the target goal's entries (needed for habits: at most one
 * check-in per day, so a day already checked in by hand or by another source gets no second entry).
 * Returns what to save and/or delete.
 */
export function syncSourcedEntry(
  source: EntrySource,
  want: SourceWant | null,
  goal: Goal | undefined,
  current: ProgressEntry | undefined,
  goalEntries: ProgressEntry[] = [],
): { put?: ProgressEntry; remove?: string } {
  if (!want) return current ? { remove: current.id } : {};
  if (!goal) throw new DataError('NOT_FOUND', `Goal "${want.goalId}" does not exist`);
  requireLinkable(goal);
  assertNotFutureSource(want.date);
  if (current && current.goalId === want.goalId && current.date === want.date) return {};
  const id = sourcedEntryId(source);
  const remove = current ? { remove: current.id } : {};
  if (goal.kind === 'habit' && goalEntries.some((e) => e.date === want.date && e.id !== id)) return remove;
  return { ...remove, put: entrySchema.parse({ id, goalId: want.goalId, date: want.date, value: 1, loggedAt: nowIso(), source }) };
}

/**
 * After an import (or any bulk change): sources are the truth. Drops links to goals that can't take
 * them, then regenerates every sourced entry from the sources. Manual entries are untouched.
 */
export function reconcileSources(data: BackupData): BackupData {
  const linkable = new Set(data.goals.filter(isLinkable).map((g) => g.id));
  const previous = new Map(data.entries.filter((e) => e.source).map((e) => [e.id, e]));
  const content = (data.content ?? []).map(({ goalId, ...c }) => (goalId && linkable.has(goalId) ? { ...c, goalId } : c));
  const contentIds = new Set(content.map((c) => c.id));
  const plans = (data.plans ?? []).map(({ goalId, contentId, ...p }) => ({
    ...p,
    ...(goalId && linkable.has(goalId) ? { goalId } : {}),
    ...(contentId && contentIds.has(contentId) ? { contentId } : {}),
  }));
  const planById = new Map(plans.map((p) => [p.id, p]));
  const books = (data.books ?? []).map(({ goalId, ...b }) => (goalId && linkable.has(goalId) ? { ...b, goalId } : b));
  const planStates = (data.planStates ?? []).filter((s) => planById.has(s.planId));
  const habits = new Set(data.goals.filter((g) => g.kind === 'habit').map((g) => g.id));
  const manual = data.entries.filter((e) => !e.source);
  const taken = new Set(manual.filter((e) => habits.has(e.goalId)).map((e) => `${e.goalId}|${e.date}`));
  const make = (want: SourceWant | null, source: EntrySource, fallbackAt: string): ProgressEntry[] => {
    if (!want) return [];
    if (habits.has(want.goalId)) {
      const key = `${want.goalId}|${want.date}`;
      if (taken.has(key)) return [];
      taken.add(key);
    }
    const id = sourcedEntryId(source);
    return [{ id, goalId: want.goalId, date: want.date, value: 1, loggedAt: previous.get(id)?.loggedAt ?? fallbackAt, source }];
  };
  const regenerated = [
    ...content.flatMap((c) => make(contentWant(c), { type: 'content', id: c.id }, c.updatedAt)),
    ...planStates.flatMap((s) => make(planWant(planById.get(s.planId)!, s), planSource(s), s.doneAt ?? s.date)),
    ...books.flatMap((b) => make(bookWant(b), { type: 'book', id: b.id }, b.updatedAt)),
  ];
  const { contentGoalId, readingGoalId, ...settings } = data.settings ?? {};
  return {
    ...data,
    content,
    plans,
    planStates,
    books,
    entries: [...manual, ...regenerated],
    settings: {
      ...settings,
      ...(contentGoalId && linkable.has(contentGoalId) ? { contentGoalId } : {}),
      ...(readingGoalId && linkable.has(readingGoalId) ? { readingGoalId } : {}),
    },
  };
}
