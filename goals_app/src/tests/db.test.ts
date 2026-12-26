import { describe, expect, it } from 'vitest';
import { toDataError } from '../core/utils/errors';
import { GoalsDB } from '../data/database';
import { createDexieBackend } from '../data/dexieBackend';

describe('IndexedDB', () => {
  it('keeps the data after a reload', async () => {
    const first = new GoalsDB('reload');
    const before = createDexieBackend(first);
    await before.initializeApp();
    const goal = await before.createGoal({ kind: 'numeric', areaId: 'area_fun', title: 'Read', unit: 'books', targetValue: 24, aggregation: 'sum' });
    await before.logProgress(goal.id, { value: 1 });
    first.close();

    const after = createDexieBackend(new GoalsDB('reload'));
    expect(await after.initializeApp()).toEqual({ seededAreas: 0 });
    expect(await after.getGoal(goal.id)).toEqual(goal);
    expect(await after.getGoalProgress(goal.id)).toMatchObject({ current: 1 });
  });

  it('does not lose simultaneous milestone changes', async () => {
    const b = createDexieBackend(new GoalsDB('concurrent'));
    await b.initializeApp();
    const goal = await b.createGoal({ kind: 'milestone', areaId: 'area_fun', title: 'Trip' });
    await Promise.all(['a', 'b', 'c'].map((title) => b.addMilestone(goal.id, { title })));
    expect(await b.getGoalProgress(goal.id)).toMatchObject({ remaining: 3 });
  });

  it('maps storage errors to stable codes', () => {
    const named = (name: string, inner?: object) => Object.assign(new Error('x'), { name, inner });
    expect(toDataError(named('QuotaExceededError'), 'Save').code).toBe('QUOTA');
    expect(toDataError(named('AbortError', { name: 'QuotaExceededError' }), 'Save').code).toBe('QUOTA');
    expect(toDataError(named('ConstraintError'), 'Save').code).toBe('CONFLICT');
    expect(toDataError('boom', 'Save').code).toBe('DB');
  });
});
