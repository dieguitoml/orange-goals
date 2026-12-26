/**
 * Habit progress. A period is a day (`per: 'day'`) or a Monday-to-Sunday week (`per: 'week'`).
 * percent = met periods / all periods in the window, so habits sit in pace and averages like other
 * goals; adherence = met / elapsed periods is what the habit card leads with.
 */
import type { HabitGoal, LocalDate, ProgressEntry } from '../types';
import { addDays, dayOfWeek, daysBetween } from '../utils/dates';

export interface Period {
  start: LocalDate;
  end: LocalDate;
  /** Check-ins needed (less than `times` for a week cut short by the window). */
  need: number;
}

const mondayOf = (date: LocalDate) => addDays(date, -((dayOfWeek(date) + 6) % 7));

/** Every period overlapping [startDate, deadline], clipped to it. */
export function habitPeriods(goal: HabitGoal): Period[] {
  const out: Period[] = [];
  if (goal.frequency.per === 'day') {
    for (let d = goal.startDate; d <= goal.deadline; d = addDays(d, 1)) out.push({ start: d, end: d, need: 1 });
    return out;
  }
  const times = goal.frequency.times;
  for (let monday = mondayOf(goal.startDate); monday <= goal.deadline; monday = addDays(monday, 7)) {
    const start = monday < goal.startDate ? goal.startDate : monday;
    const sunday = addDays(monday, 6);
    const end = sunday > goal.deadline ? goal.deadline : sunday;
    const days = daysBetween(start, end) + 1;
    out.push({ start, end, need: Math.min(times, days) });
  }
  return out;
}

export interface HabitStats {
  met: number;
  total: number;
  /** 0–100; null before the first period has elapsed or been met. */
  adherencePercent: number | null;
  streak: number;
  bestStreak: number;
  thisPeriod: { done: number; target: number } | null;
}

/** `entries`: the habit's check-ins (one per day). `date`: "today" for elapsed/current period. */
export function habitStats(goal: HabitGoal, entries: ProgressEntry[], date: LocalDate): HabitStats {
  const days = new Set(entries.map((e) => e.date));
  const periods = habitPeriods(goal);
  const done = (p: Period) => {
    let n = 0;
    for (let d = p.start; d <= p.end; d = addDays(d, 1)) if (days.has(d)) n++;
    return n;
  };
  const counted = periods.map((p) => ({ ...p, done: done(p) }));
  const isMet = (p: (typeof counted)[number]) => p.done >= p.need;
  const met = counted.filter(isMet).length;

  const currentIndex = counted.findIndex((p) => p.start <= date && date <= p.end);
  const current = currentIndex >= 0 ? counted[currentIndex]! : null;
  // Elapsed = finished periods, plus the current one once it's met (an unfinished week isn't a miss yet).
  const finished = counted.filter((p) => p.end < date);
  const elapsed = finished.length + (current && isMet(current) ? 1 : 0);
  const metElapsed = finished.filter(isMet).length + (current && isMet(current) ? 1 : 0);

  // Streak ends at the current period if met, otherwise at the previous one.
  const lastIndex = currentIndex >= 0 ? currentIndex : date > goal.deadline ? counted.length - 1 : -1;
  let streak = 0;
  for (let i = current && !isMet(current) ? lastIndex - 1 : lastIndex; i >= 0 && isMet(counted[i]!); i--) streak++;
  let bestStreak = 0;
  let run = 0;
  for (const p of counted) {
    run = isMet(p) ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }

  return {
    met,
    total: counted.length,
    adherencePercent: elapsed ? (metElapsed / elapsed) * 100 : null,
    streak,
    bestStreak,
    thisPeriod: current ? { done: current.done, target: current.need } : null,
  };
}
