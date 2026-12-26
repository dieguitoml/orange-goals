import type { Pace } from '../types';

export interface PaceInput {
  /** Actual progress, 0–100. */
  percent: number;
  /** Where a steady pace would be, 0–100. Reaches 100 on the deadline. */
  expectedPercent: number;
  isDone: boolean;
  /** False before the goal's start date. */
  hasStarted: boolean;
}

/** Percentage points around the expected progress that still count as "on track". */
export const PACE_TOLERANCE = 10;

/**
 * TODO(Irene): this is a placeholder so that the rest of the app works. How far behind schedule
 * counts as "behind" is your call: it drives the dashboard's colors and nudges. Some options:
 * a tighter or wider band, a band relative to `expectedPercent`, or more slack early in the year.
 */
export function computePace({ percent, expectedPercent, isDone, hasStarted }: PaceInput): Pace {
  if (isDone) return 'done';
  if (!hasStarted && percent === 0) return 'notStarted';
  if (expectedPercent >= 100) return 'behind';
  const gap = percent - expectedPercent;
  if (gap < -PACE_TOLERANCE) return 'behind';
  return gap > PACE_TOLERANCE ? 'ahead' : 'onTrack';
}
