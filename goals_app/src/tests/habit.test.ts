import { describe, expect, it } from 'vitest';
import { computeGoalProgress } from '../core/progress';
import { habitPeriods, habitStats } from '../core/progress/habit';
import type { HabitGoal, ProgressEntry } from '../core/types';

// 2027-01-04 is a Monday.
const habit = (frequency: HabitGoal['frequency'], startDate = '2027-01-04', deadline = '2027-01-31'): HabitGoal => ({
  id: 'goal_h', areaId: 'area_health', title: 'Gym', kind: 'habit', frequency, startDate, deadline, status: 'active', createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z',
});
const checkIns = (...dates: string[]): ProgressEntry[] => dates.map((date, i) => ({ id: `e${i}`, goalId: 'goal_h', date, value: 1, loggedAt: `${date}T08:00:00.000Z` }));

describe('habit periods', () => {
  it('daily: one per day', () => {
    expect(habitPeriods(habit({ per: 'day' }))).toHaveLength(28);
  });
  it('weekly: Monday–Sunday weeks, clipped, with fewer check-ins needed in a short week', () => {
    const periods = habitPeriods(habit({ per: 'week', times: 3 }, '2027-01-08', '2027-01-26')); // Fri → Tue
    expect(periods).toEqual([
      { start: '2027-01-08', end: '2027-01-10', need: 3 },
      { start: '2027-01-11', end: '2027-01-17', need: 3 },
      { start: '2027-01-18', end: '2027-01-24', need: 3 },
      { start: '2027-01-25', end: '2027-01-26', need: 2 },
    ]);
  });
});

describe('habit stats', () => {
  const gym = habit({ per: 'week', times: 3 });
  it('counts met weeks, adherence over finished weeks, and the current week only once met', () => {
    const entries = checkIns('2027-01-04', '2027-01-06', '2027-01-08', '2027-01-12', '2027-01-19', '2027-01-20', '2027-01-21');
    // Wed of week 3 (callers pass entries up to that day): week 1 met, week 2 missed, week 3 at 2 of 3.
    const wed = habitStats(gym, entries.slice(0, 6), '2027-01-20');
    expect(wed).toMatchObject({ met: 1, total: 4, streak: 0, bestStreak: 1, thisPeriod: { done: 2, target: 3 } });
    expect(wed.adherencePercent).toBe(50);
    const thu = habitStats(gym, entries, '2027-01-21');
    expect(thu).toMatchObject({ met: 2, streak: 1, thisPeriod: { done: 3, target: 3 } });
    expect(thu.adherencePercent).toBeCloseTo((2 / 3) * 100); // weeks 1, 2 finished + week 3 met
  });
  it('an open current week does not break the streak', () => {
    const entries = checkIns('2027-01-04', '2027-01-05', '2027-01-06', '2027-01-11', '2027-01-12', '2027-01-13');
    expect(habitStats(gym, entries, '2027-01-18')).toMatchObject({ streak: 2, bestStreak: 2, thisPeriod: { done: 0, target: 3 } });
    expect(habitStats(gym, entries, '2027-01-25')).toMatchObject({ streak: 0 });
  });
  it('no adherence before anything elapsed; nothing current outside the window', () => {
    expect(habitStats(gym, [], '2027-01-04')).toMatchObject({ adherencePercent: null, streak: 0, thisPeriod: { done: 0, target: 3 } });
    expect(habitStats(gym, [], '2026-12-01').thisPeriod).toBeNull();
    expect(habitStats(habit({ per: 'day' }), checkIns('2027-01-30', '2027-01-31'), '2027-03-01')).toMatchObject({ streak: 2, thisPeriod: null });
  });
});

describe('habit progress', () => {
  it('percent = met / all periods, pace against the calendar, no projected finish', () => {
    const daily = habit({ per: 'day' }, '2027-01-01', '2027-01-10');
    const p = computeGoalProgress(daily, checkIns('2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'), '2027-01-05');
    expect(p).toMatchObject({ current: 5, percent: 50, remaining: 5, pace: 'onTrack' }); // 50% vs 44% planned
    expect(p.projectedFinish).toBeUndefined();
    expect(p.habit).toMatchObject({ adherencePercent: 100, streak: 5, bestStreak: 5 });
    expect(computeGoalProgress(daily, checkIns(...Array.from({ length: 10 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`)), '2027-01-10').pace).toBe('done');
  });
});
