import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalsBackend } from '../api';
import type { NumericGoalInput } from '../core/types';
import { createDexieBackend } from '../data/dexieBackend';
import { GoalsDB } from '../data/database';
import { createDemoData } from '../mock/demoData';
import { createMemoryBackend } from '../mock/memoryBackend';

let dbCount = 0;
const implementations: [string, () => GoalsBackend][] = [
  ['dexie', () => createDexieBackend(new GoalsDB(`content_${dbCount++}`))],
  ['memory', () => createMemoryBackend(null)],
];

const POSTS: NumericGoalInput = { kind: 'numeric', areaId: 'area_career', title: '100 posts', unit: 'posts', targetValue: 100, aggregation: 'sum', startDate: '2027-01-01' };

/** Content board, capture and links: same suite for both backends. */
describe.each(implementations)('content contract: %s', (_name, create) => {
  let b: GoalsBackend;
  let goalId: string;
  const setNow = (iso: string) => vi.setSystemTime(new Date(iso));
  const code = (code: string) => expect.objectContaining({ name: 'DataError', code });
  const sourced = async (id = goalId) => (await b.listEntries(id)).filter((e) => e.source);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setNow('2027-07-02T12:00:00');
    b = create();
    await b.initializeApp();
    goalId = (await b.createGoal(POSTS)).id;
  });
  afterEach(() => vi.useRealTimers());

  describe('cards', () => {
    it('sets ideas aside and brings them back', async () => {
    const [a, c] = [await b.createContent({ title: 'a' }), await b.createContent({ title: 'c' })];
    expect(await b.moveContent(a.id, 'discarded')).toMatchObject({ stage: 'discarded', order: 0 });
    expect(await b.listContent({ stage: 'idea' })).toMatchObject([{ id: c.id, order: 0 }]);
    expect((await b.listContent()).map((x) => x.title)).toEqual(['c', 'a']);
    expect((await b.getDashboard()).contentCounts).toMatchObject({ idea: 1, discarded: 1 });
    expect(await b.moveContent(a.id, 'idea')).toMatchObject({ stage: 'idea', order: 1 });
    await expect(b.createContent({ title: 'x', stage: 'discarded' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('signs new cards with the name in settings, unless told otherwise', async () => {
    expect(await b.createContent({ title: 'x' })).not.toHaveProperty('author');
    await b.updateSettings({ me: 'Ana' });
    const card = await b.createContent({ title: 'x' });
    expect(card.author).toBe('Ana');
    expect((await b.createContent({ title: 'x', author: 'Bea' })).author).toBe('Bea');
    expect(await b.createContent({ title: 'x', author: null })).not.toHaveProperty('author');
    expect((await b.inboxToContent((await b.captureThought('y')).id)).author).toBe('Ana');
    expect(await b.updateContent(card.id, { author: null })).not.toHaveProperty('author');
    expect(await b.updateSettings({ me: null })).not.toHaveProperty('me');
  });

  it('creates ideas at the end of the column, linked to the default goal unless opted out', async () => {
      const plain = await b.createContent({ title: '  Core finisher ' });
      expect(plain).toMatchObject({ title: 'Core finisher', format: 'reel', stage: 'idea', order: 0 });
      expect(plain.goalId).toBeUndefined();
      await b.updateSettings({ contentGoalId: goalId });
      expect(await b.createContent({ title: 'Oats', format: 'carousel', topic: 'Food' })).toMatchObject({ goalId, order: 1 });
      expect((await b.createContent({ title: 'No goal', goalId: null })).goalId).toBeUndefined();
      expect(await b.createContent({ title: 'Bag', stage: 'toRecord' })).toMatchObject({ stage: 'toRecord', order: 0 });
    });

    it('validates input and links', async () => {
      const latest = await b.createGoal({ ...POSTS, title: 'Weight', aggregation: 'latest', startValue: 70, targetValue: 65 });
      const milestone = await b.createGoal({ kind: 'milestone', areaId: 'area_fun', title: 'Trip' });
      await expect(b.createContent({ title: '' })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createContent({ title: 'x', stage: 'posted' } as never)).rejects.toEqual(code('VALIDATION'));
      await expect(b.createContent({ title: 'x', goalId: latest.id })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createContent({ title: 'x', goalId: milestone.id })).rejects.toEqual(code('VALIDATION'));
      await expect(b.createContent({ title: 'x', goalId: 'nope' })).rejects.toEqual(code('NOT_FOUND'));
      await expect(b.updateSettings({ contentGoalId: milestone.id })).rejects.toEqual(code('VALIDATION'));
      expect(await b.listContent()).toEqual([]);
    });

    it('patches fields; null clears', async () => {
      const c = await b.createContent({ title: 'Bag', hook: 'Hook', topic: 'Fitness' });
      const next = await b.updateContent(c.id, { hook: null, script: 'Intro…', title: 'Gym bag' });
      expect(next).toMatchObject({ title: 'Gym bag', script: 'Intro…', topic: 'Fitness' });
      expect(next.hook).toBeUndefined();
      await expect(b.updateContent(c.id, { stage: 'posted' } as never)).rejects.toEqual(code('VALIDATION'));
      await expect(b.updateContent(c.id, { postedDate: '2027-07-01' })).rejects.toEqual(code('VALIDATION'));
    });

    it('reorders within a column and closes gaps on delete', async () => {
      const [a, c2, c3] = [await b.createContent({ title: 'A' }), await b.createContent({ title: 'B' }), await b.createContent({ title: 'C' })];
      await b.moveContent(c3.id, 'idea', { index: 0 });
      expect((await b.listContent()).map((c) => [c.title, c.order])).toEqual([['C', 0], ['A', 1], ['B', 2]]);
      await b.moveContent(a.id, 'toRecord');
      await b.deleteContent(c3.id);
      expect((await b.listContent()).map((c) => [c.title, c.stage, c.order])).toEqual([['B', 'idea', 0], ['A', 'toRecord', 0]]);
      void c2;
      await expect(b.deleteContent(c3.id)).rejects.toEqual(code('NOT_FOUND'));
    });

    it('filters by stage and lists distinct topics', async () => {
      await b.createContent({ title: 'A', topic: 'Fitness' });
      await b.createContent({ title: 'B', topic: 'fitness', stage: 'ready' });
      await b.createContent({ title: 'C', topic: 'Food' });
      expect((await b.listContent({ stage: 'ready' })).map((c) => c.title)).toEqual(['B']);
      expect(await b.listContentTopics()).toEqual(['Fitness', 'Food']);
    });
  });

  describe('posting counts toward the goal', () => {
    it('adds +1 when posted and removes it when moved back', async () => {
      const c = await b.createContent({ title: 'Bag', goalId });
      const posted = await b.moveContent(c.id, 'posted');
      expect(posted).toMatchObject({ stage: 'posted', postedDate: '2027-07-02' });
      expect(await sourced()).toEqual([expect.objectContaining({ date: '2027-07-02', value: 1, source: { type: 'content', id: c.id } })]);
      expect(await b.getGoalProgress(goalId)).toMatchObject({ current: 1 });

      await b.moveContent(c.id, 'posted', { index: 0 }); // reorder inside Posted: still one +1
      expect(await sourced()).toHaveLength(1);

      const back = await b.moveContent(c.id, 'ready');
      expect(back.postedDate).toBeUndefined();
      expect(await sourced()).toEqual([]);
      expect(await b.getGoalProgress(goalId)).toMatchObject({ current: 0 });
    });

    it('uses the given date, rejects future dates, and moves the +1 with date and goal changes', async () => {
      const other = await b.createGoal({ ...POSTS, title: 'Reels' });
      const c = await b.createContent({ title: 'Bag', goalId });
      await expect(b.moveContent(c.id, 'posted', { postedDate: '2027-07-03' })).rejects.toEqual(code('VALIDATION'));
      expect(await b.getContent(c.id)).toEqual(c); // nothing half-applied
      await expect(b.moveContent(c.id, 'ready', { postedDate: '2027-07-01' })).rejects.toEqual(code('VALIDATION'));

      await b.moveContent(c.id, 'posted', { postedDate: '2027-06-30' });
      await b.updateContent(c.id, { postedDate: '2027-07-01' });
      expect((await sourced()).map((e) => e.date)).toEqual(['2027-07-01']);
      await b.updateContent(c.id, { goalId: other.id });
      expect(await sourced()).toEqual([]);
      expect(await sourced(other.id)).toHaveLength(1);
      await b.updateContent(c.id, { goalId: null });
      expect(await sourced(other.id)).toEqual([]);
    });

    it('posting an unlinked card adds nothing; manual logs still work alongside', async () => {
      const c = await b.createContent({ title: 'Bag' });
      await b.moveContent(c.id, 'posted');
      await b.logProgress(goalId, { value: 2, note: 'Posted from the phone' });
      expect(await b.getGoalProgress(goalId)).toMatchObject({ current: 2 });
    });

    it('sourced entries are read-only; deleting the card removes its +1', async () => {
      const c = await b.createContent({ title: 'Bag', goalId });
      await b.moveContent(c.id, 'posted');
      const [entry] = await sourced();
      await expect(b.updateEntry(entry!.id, { value: 5 })).rejects.toEqual(code('CONFLICT'));
      await expect(b.deleteEntry(entry!.id)).rejects.toEqual(code('CONFLICT'));
      await b.deleteContent(c.id);
      expect(await b.listEntries(goalId)).toEqual([]);
    });

    it('a linked goal must stay linkable; deleting it unlinks cards and the default', async () => {
      await b.updateSettings({ contentGoalId: goalId });
      const c = await b.createContent({ title: 'Bag' });
      await expect(b.updateGoal(goalId, { aggregation: 'latest' })).rejects.toEqual(code('CONFLICT'));
      await b.moveContent(c.id, 'posted');
      await b.deleteGoal(goalId);
      expect((await b.getContent(c.id)).goalId).toBeUndefined();
      expect(await b.getSettings()).toEqual({});
    });
  });

  describe('capture inbox', () => {
    it('captures, lists newest first, turns into an idea and deletes', async () => {
      const first = await b.captureThought('protein oats 3 ways');
      setNow('2027-07-02T13:00:00');
      const long = await b.captureThought(`What I eat in a day\n${'details '.repeat(30)}`);
      expect((await b.listInbox()).map((i) => i.id)).toEqual([long.id, first.id]);
      await expect(b.captureThought('   ')).rejects.toEqual(code('VALIDATION'));

      const card = await b.inboxToContent(long.id, { topic: 'Food' });
      expect(card).toMatchObject({ title: 'What I eat in a day', stage: 'idea', topic: 'Food' });
      expect(card.notes).toContain('details');
      await b.deleteInboxItem(first.id);
      expect(await b.listInbox()).toEqual([]);
      await expect(b.inboxToContent(first.id)).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  it('counts cards and inbox on the dashboard', async () => {
    await b.createContent({ title: 'A' });
    await b.createContent({ title: 'B', stage: 'toEdit' });
    await b.captureThought('x');
    const d = await b.getDashboard();
    expect(d.contentCounts).toEqual({ discarded: 0, idea: 1, toRecord: 0, toEdit: 1, ready: 0, posted: 0 });
    expect(d.inboxCount).toBe(1);
  });

  describe('backup', () => {
    it('round-trips cards, inbox and settings', async () => {
      await b.updateSettings({ contentGoalId: goalId });
      const c = await b.createContent({ title: 'Bag' });
      await b.moveContent(c.id, 'posted');
      await b.captureThought('later');
      const backup = await b.exportData();
      const other = create();
      await other.initializeApp();
      expect(await other.importData(JSON.stringify(backup), { mode: 'replace' })).toMatchObject({ content: { imported: 1 }, inbox: { imported: 1 } });
      expect((await other.exportData()).data).toEqual(backup.data);
    });

    it('rebuilds +1s from the cards and drops dangling links', async () => {
      const c = await b.createContent({ title: 'Bag', goalId });
      await b.moveContent(c.id, 'posted');
      const file = await b.exportData();
      const tampered = structuredClone(file);
      tampered.data.entries = tampered.data.entries.filter((e) => !e.source); // posted card without its +1
      tampered.data.content!.push({ ...tampered.data.content![0]!, id: 'content_x', goalId: 'goal_gone' });
      tampered.data.settings = { contentGoalId: 'goal_gone' };
      await b.importData(tampered, { mode: 'replace' });
      expect(await sourced()).toHaveLength(1);
      expect((await b.getContent('content_x')).goalId).toBeUndefined();
      expect(await b.getSettings()).toEqual({});
    });

    it('merge keeps local cards unless the backup has a newer edit, and keeps the +1s consistent', async () => {
      const c = await b.createContent({ title: 'Bag', goalId });
      const backup = await b.exportData(); // card in Idea
      setNow('2027-07-02T14:00:00');
      await b.moveContent(c.id, 'posted'); // newer local edit
      expect(await b.importData(backup, { mode: 'merge' })).toMatchObject({ content: { imported: 0, skipped: 1 } });
      expect(await b.getContent(c.id)).toMatchObject({ stage: 'posted' });
      expect(await sourced()).toHaveLength(1);
    });

    it('imports backups made before content existed', async () => {
      const old = await b.exportData();
      const { content: _c, inbox: _i, settings: _s, ...data } = old.data;
      await b.importData({ ...old, data }, { mode: 'replace' });
      expect(await b.listContent()).toEqual([]);
    });

    it('demo data posts count toward the posts goal', async () => {
      await b.importData({ ...(await b.exportData()), data: createDemoData() }, { mode: 'replace' });
      expect(await b.getGoalProgress('goal_posts')).toMatchObject({ current: 9 });
      expect((await b.getDashboard()).contentCounts).toMatchObject({ idea: 3, posted: 9 });
    });
  });
});
