/**
 * "X counts toward a goal" (design: approach A). A source event (card posted, later: plan ticked,
 * book finished) owns exactly one entry on its linked goal. The entry id is derived from the
 * source, so syncing and rebuilding are idempotent. Pure: backends load, call, and save.
 */
import type { BackupData, ContentItem, EntrySource, Goal, LocalDate, ProgressEntry } from '../types';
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
  const habits = new Set(data.goals.filter((g) => g.kind === 'habit').map((g) => g.id));
  const manual = data.entries.filter((e) => !e.source);
  const taken = new Set(manual.filter((e) => habits.has(e.goalId)).map((e) => `${e.goalId}|${e.date}`));
  const regenerated = content.flatMap((c): ProgressEntry[] => {
    const want = contentWant(c);
    if (!want) return [];
    if (habits.has(want.goalId)) {
      const key = `${want.goalId}|${want.date}`;
      if (taken.has(key)) return [];
      taken.add(key);
    }
    const source: EntrySource = { type: 'content', id: c.id };
    const id = sourcedEntryId(source);
    return [{ id, goalId: want.goalId, date: want.date, value: 1, loggedAt: previous.get(id)?.loggedAt ?? c.updatedAt, source }];
  });
  const { contentGoalId, ...settings } = data.settings ?? {};
  return {
    ...data,
    content,
    entries: [...manual, ...regenerated],
    settings: contentGoalId && linkable.has(contentGoalId) ? { ...settings, contentGoalId } : settings,
  };
}
