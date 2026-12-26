import type { Goal, GoalProgress, LocalDate, ProgressEntry, TrendPoint } from '../types';
import { sortEntries } from '../goals';
import { addDays, daysBetween, toLocalDate } from '../utils/dates';
import { habitPeriods, habitStats } from './habit';
import { computePace } from './pace';

const clampPercent = (n: number) => Math.min(100, Math.max(0, n));
/** Removes binary noise, so that ten logs of 0.1 reach a target of 1. */
const denoise = (n: number) => Number(n.toPrecision(12));
/** Projections further away than this say nothing useful. */
const MAX_PROJECTION_DAYS = 36_500;

/** Numeric: value reached (`entries` in any order). Milestone: milestones done. Habit: periods met. */
export function computeCurrent(goal: Goal, entries: ProgressEntry[]): number {
  if (goal.kind === 'milestone') return goal.milestones.filter((m) => m.doneAt).length;
  if (goal.kind === 'habit') return habitStats(goal, entries, goal.startDate).met;
  if (goal.aggregation === 'sum') return denoise(entries.reduce((sum, e) => sum + e.value, goal.startValue));
  return sortEntries(entries).at(-1)?.value ?? goal.startValue;
}

/** 0–100. Works in both directions: a target below the start value means "bring it down". */
export function computePercent(goal: Goal, current: number): number {
  const [start, target] =
    goal.kind === 'milestone' ? [0, goal.milestones.length] : goal.kind === 'habit' ? [0, habitPeriods(goal).length] : [goal.startValue, goal.targetValue];
  if (target === start) return 0; // a checklist without milestones yet
  return clampPercent(((current - start) / (target - start)) * 100);
}

/** Linear from 0 on the start date to 100 on the deadline. */
export function computeExpectedPercent(startDate: LocalDate, deadline: LocalDate, date: LocalDate): number {
  if (date < startDate) return 0;
  if (date >= deadline) return 100;
  return (daysBetween(startDate, date) / daysBetween(startDate, deadline)) * 100;
}

/** Date on which 100% is reached at the average speed since `startDate`. */
export function projectFinish(startDate: LocalDate, date: LocalDate, percent: number): LocalDate | undefined {
  const elapsed = daysBetween(startDate, date);
  if (percent <= 0 || percent >= 100 || elapsed <= 0) return undefined;
  const days = Math.ceil((elapsed * 100) / percent);
  return days > MAX_PROJECTION_DAYS ? undefined : addDays(startDate, days);
}

/** Uses every entry and milestone given; apply `asOf` first to look at a past day. */
export function computeGoalProgress(goal: Goal, entries: ProgressEntry[], date: LocalDate): GoalProgress {
  const current = computeCurrent(goal, entries);
  const percent = computePercent(goal, current);
  const expectedPercent = computeExpectedPercent(goal.startDate, goal.deadline, date);
  const isDone = goal.status === 'done' || percent >= 100;
  const target = goal.kind === 'milestone' ? goal.milestones.length : goal.kind === 'habit' ? habitPeriods(goal).length : goal.targetValue;
  const goesDown = goal.kind === 'numeric' && goal.targetValue < goal.startValue;
  // A habit can't be finished early: projecting a finish date says nothing.
  const projectedFinish = isDone || goal.kind === 'habit' ? undefined : projectFinish(goal.startDate, date, percent);
  const stats = goal.kind === 'habit' ? habitStats(goal, entries, date) : undefined;
  return {
    current,
    percent,
    expectedPercent,
    pace: computePace({ percent, expectedPercent, isDone, hasStarted: date >= goal.startDate }),
    remaining: Math.max(0, denoise(goesDown ? current - target : target - current)),
    ...(projectedFinish ? { projectedFinish } : {}),
    ...(stats
      ? { habit: { adherencePercent: stats.adherencePercent, streak: stats.streak, bestStreak: stats.bestStreak, thisPeriod: stats.thisPeriod } }
      : {}),
  };
}

/** The goal as it was at the end of `date`: later entries and milestone completions are dropped. */
export function asOf(goal: Goal, entries: ProgressEntry[], date: LocalDate): { goal: Goal; entries: ProgressEntry[] } {
  if (goal.kind !== 'milestone') return { goal, entries: entries.filter((e) => e.date <= date) };
  const milestones = goal.milestones.map(({ doneAt, ...m }) => (doneAt && toLocalDate(new Date(doneAt)) <= date ? { ...m, doneAt } : m));
  return { goal: { ...goal, milestones }, entries: [] };
}

/** One point per day with activity, plus the start date as the baseline. */
export function computeTrend(goal: Goal, entries: ProgressEntry[]): TrendPoint[] {
  const activeDays =
    goal.kind !== 'milestone' ? entries.map((e) => e.date) : goal.milestones.flatMap((m) => (m.doneAt ? toLocalDate(new Date(m.doneAt)) : []));
  const days = [...new Set(activeDays)].sort();
  if (days[0] === undefined || goal.startDate < days[0]) days.unshift(goal.startDate);
  return days.map((date) => {
    const then = asOf(goal, entries, date);
    const value = computeCurrent(then.goal, then.entries);
    return {
      date,
      value,
      percent: computePercent(goal, value),
      expectedPercent: computeExpectedPercent(goal.startDate, goal.deadline, date),
    };
  });
}
