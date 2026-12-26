import { describe, expect, it } from 'vitest';
import { computeExpectedPercent, computePace, projectFinish } from '../core/progress';

const YEAR = ['2027-01-01', '2027-12-31'] as const;

describe('computeExpectedPercent', () => {
  it.each([
    ['before the start', '2026-12-31', 0],
    ['on Jan 1', '2027-01-01', 0],
    ['halfway', '2027-07-02', 50],
    ['the day before the deadline', '2027-12-30', (363 / 364) * 100],
    ['on Dec 31', '2027-12-31', 100],
    ['after the deadline', '2028-03-01', 100],
  ])('%s', (_case, date, expected) => expect(computeExpectedPercent(...YEAR, date)).toBeCloseTo(expected));

  it('handles a one-day goal', () => {
    expect(computeExpectedPercent('2027-05-01', '2027-05-01', '2027-04-30')).toBe(0);
    expect(computeExpectedPercent('2027-05-01', '2027-05-01', '2027-05-01')).toBe(100);
  });
});

/** Only the clear-cut cases: the exact thresholds are a product choice (see pace.ts). */
describe('computePace', () => {
  const pace = (percent: number, expectedPercent: number, extra = {}) => computePace({ percent, expectedPercent, isDone: false, hasStarted: true, ...extra });
  it('covers every state', () => {
    expect(pace(100, 40, { isDone: true })).toBe('done');
    expect(pace(0, 0, { hasStarted: false })).toBe('notStarted');
    expect(pace(50, 50)).toBe('onTrack');
    expect(pace(5, 80)).toBe('behind');
    expect(pace(80, 5)).toBe('ahead');
  });
  it('is behind when the deadline passed with a lot left', () => expect(pace(50, 100)).toBe('behind'));
});

describe('projectFinish', () => {
  it('extrapolates the average speed', () => {
    expect(projectFinish('2027-01-01', '2027-01-11', 10)).toBe('2027-04-11');
    expect(projectFinish('2027-01-01', '2027-07-02', 50)).toBe('2027-12-31');
  });
  it('has nothing to say without progress, elapsed time or a sensible horizon', () => {
    expect(projectFinish('2027-01-01', '2027-02-01', 0)).toBeUndefined();
    expect(projectFinish('2027-01-01', '2027-02-01', 100)).toBeUndefined();
    expect(projectFinish('2027-01-01', '2027-01-01', 5)).toBeUndefined();
    expect(projectFinish('2027-01-01', '2027-12-01', 0.0001)).toBeUndefined();
  });
});
