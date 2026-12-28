/**
 * Example data on first start (pure rules, shared by both backends).
 *
 * An app with nothing of the user's in it is filled with the example dataset once. The example
 * records have fixed ids, so `withoutDemo` can later remove exactly them (and whatever hangs off
 * them) while keeping everything the user made, even when it sits next to or links to an example.
 */
import { LEGACY_AREA_NAMES, SEED_AREAS } from '../constants';
import { reconcileSources } from '../links';
import type { Area, BackupData } from '../types';

/** Stored in meta under `demo`. Absent = not decided yet; any value = never load it again. */
export type DemoState = 'active' | 'skipped' | 'cleared';
export const DEMO_META_KEY = 'demo';

/** True when the user has made anything at all (areas don't count: they are seeded). */
export function hasUserData(data: BackupData): boolean {
  return [data.goals, data.entries, data.content, data.inbox, data.plans, data.books, data.priorities, data.tasks, data.research, data.movements].some((list) => (list?.length ?? 0) > 0);
}

/** The app with the example data in it. Areas the user added are kept; seeded ones take the demo's version. */
export function withDemo(current: BackupData, demo: BackupData): BackupData {
  const demoAreaIds = new Set(demo.areas.map((a) => a.id));
  return reconcileSources({
    ...demo,
    areas: [...demo.areas, ...current.areas.filter((a) => !demoAreaIds.has(a.id))],
    settings: { ...current.settings, ...demo.settings },
  });
}

/**
 * The app without the example data. Removes the example records, entries on example goals,
 * check-ins of example plans and example priority slots; links from the user's records to removed
 * goals or cards are dropped by reconcileSources. Areas stay (they are the seeded ones).
 */
export function withoutDemo(current: BackupData, demo: BackupData): { data: BackupData; removed: number } {
  const ids = <T extends { id: string }>(list: readonly T[] | undefined) => new Set((list ?? []).map((x) => x.id));
  const demoGoals = ids(demo.goals);
  const demoEntries = ids(demo.entries);
  const demoContent = ids(demo.content);
  const demoInbox = ids(demo.inbox);
  const demoPlans = ids(demo.plans);
  const demoBooks = ids(demo.books);
  const demoSlots = new Set((demo.priorities ?? []).flatMap((d) => d.slots.flatMap((s) => (s ? [s.id] : []))));

  let removed = 0;
  const keep = <T>(list: readonly T[] | undefined, isDemo: (x: T) => boolean): T[] =>
    (list ?? []).filter((x) => (isDemo(x) ? (removed++, false) : true));

  const goals = keep(current.goals, (g) => demoGoals.has(g.id));
  // Not counted: entries belong to the goal they are on. Sourced entries are rebuilt by reconcileSources.
  const entries = current.entries.filter((e) => !demoEntries.has(e.id) && !demoGoals.has(e.goalId));
  const content = keep(current.content, (c) => demoContent.has(c.id));
  const inbox = keep(current.inbox, (i) => demoInbox.has(i.id));
  const plans = keep(current.plans, (p) => demoPlans.has(p.id));
  const books = keep(current.books, (b) => demoBooks.has(b.id));
  const priorities = (current.priorities ?? []).flatMap((day) => {
    const slots = day.slots.map((s) => (s && demoSlots.has(s.id) ? (removed++, null) : s));
    return slots.some(Boolean) ? [{ ...day, slots }] : [];
  });
  // The example chart goes too, unless the user has made it their own.
  const keepMandala = current.mandala && current.mandala.goal !== demo.mandala?.goal;

  const { mandala: _dropped, ...rest } = current;
  const data = reconcileSources({
    ...rest,
    ...(keepMandala ? { mandala: current.mandala } : {}),
    goals,
    entries,
    content,
    inbox,
    plans,
    planStates: current.planStates ?? [],
    books,
    priorities,
  });
  return { data, removed };
}

/** Seeded areas still carrying their original English name get the Spanish one. Returns only the changed areas. */
export function renameLegacyAreas(areas: readonly Area[]): Area[] {
  const spanish = new Map(SEED_AREAS.map((a) => [a.id, a]));
  return areas.flatMap((a) => {
    const seed = spanish.get(a.id);
    return seed && LEGACY_AREA_NAMES[a.id] === a.name ? [{ ...a, name: seed.name, emoji: seed.emoji, color: seed.color }] : [];
  });
}
