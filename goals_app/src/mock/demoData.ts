import { SEED_AREAS } from '../core/constants';
import { reconcileSources } from '../core/links';
import type { BackupData, ContentItem, Goal, Mandala, ProgressEntry } from '../core/types';
import { addDays, parseLocalDate, today } from '../core/utils/dates';

/** Realistic demo content, relative to today so that it always looks current. */
export function createDemoData(): BackupData {
  const day = (offset: number) => addDays(today(), offset);
  const at = (offset: number) => new Date(parseLocalDate(day(offset)).getTime() + 9 * 3_600_000).toISOString();
  const started = { startDate: day(-120), deadline: day(245), status: 'active' as const, createdAt: at(-120), updatedAt: at(-1) };

  const goals: Goal[] = [
    { ...started, id: 'goal_run', areaId: 'area_health', title: 'Run 500 km', why: 'Feel strong and sleep better', kind: 'numeric', unit: 'km', startValue: 0, targetValue: 500, aggregation: 'sum' },
    { ...started, id: 'goal_save', areaId: 'area_money', title: 'Save €5k', why: 'A cushion for the move', kind: 'numeric', unit: '€', startValue: 0, targetValue: 5000, aggregation: 'latest' },
    { ...started, id: 'goal_posts', areaId: 'area_career', title: '100 Instagram posts', why: 'Build the fitness & lifestyle account', kind: 'numeric', unit: 'posts', startValue: 0, targetValue: 100, aggregation: 'sum' },
    { ...started, id: 'goal_gym', areaId: 'area_health', title: 'Gym 3×/week', why: 'Strong for the camera and for me', kind: 'habit', frequency: { per: 'week', times: 3 } },
    { ...started, id: 'goal_water', areaId: 'area_health', title: 'Drink 2.8 L of water', kind: 'habit', frequency: { per: 'day' } },
    { ...started, id: 'goal_read', areaId: 'area_fun', title: 'Read 24 books', kind: 'numeric', unit: 'books', startValue: 0, targetValue: 24, aggregation: 'sum' },
    {
      ...started,
      id: 'goal_spanish',
      areaId: 'area_learning',
      title: 'Learn Spanish B2',
      kind: 'milestone',
      milestones: [
        { id: 'ms_course', title: 'Finish the B1 course', doneAt: at(-60), order: 0 },
        { id: 'ms_podcast', title: 'Follow a podcast without subtitles', doneAt: at(-9), order: 1 },
        { id: 'ms_mock', title: 'Pass a mock exam', dueDate: day(12), order: 2 },
        { id: 'ms_register', title: 'Register for the DELE exam', dueDate: day(-2), order: 3 },
        { id: 'ms_exam', title: 'Take the DELE B2 exam', dueDate: day(150), order: 4 },
      ],
    },
  ];

  const log = (goalId: string, values: [offset: number, value: number, note?: string][]): ProgressEntry[] =>
    values.map(([offset, value, note], i) => ({ id: `entry_${goalId}_${i}`, goalId, date: day(offset), value, ...(note ? { note } : {}), loggedAt: at(offset) }));

  const pillar = (title: string, done: number, actions: string[]) => ({
    title,
    actions: Array.from({ length: 8 }, (_, i) => ({ title: actions[i] ?? '', done: i < done })),
  });
  const mandala: Mandala = {
    goal: 'A calmer, stronger 2027',
    updatedAt: at(-1),
    pillars: [
      pillar('Body', 3, ['Run twice a week', 'Stretch every morning', 'Cook at home', 'Yearly check-up', 'Gym on Mondays', 'Drink more water', 'Walk to work', 'Try climbing']),
      pillar('Rest', 2, ['Phone out of the bedroom', 'In bed by 23:00', 'One free evening', 'No coffee after 15:00']),
      pillar('Mind', 1, ['Read 24 books', 'Ten quiet minutes', 'Write on Sundays', 'One museum a month', 'Less news']),
      pillar('Work', 0, ['Ask for feedback', 'Lead one project', 'Say no more often']),
      pillar('Money', 4, ['Save €5k', 'Track spending', 'Cancel old subscriptions', 'Emergency fund', 'Learn about investing']),
      pillar('Spanish', 2, ['Finish the B1 course', 'Podcast on the way home', 'Mock exam', 'Take the DELE B2']),
      pillar('People', 0, ['Call home on Sundays', 'Monthly dinner', 'Remember birthdays']),
      pillar('', 0, []),
    ],
  };

  // Monday-based weeks: every week's Mon, Wed, Fri up to yesterday, skipping weeks 10 and 11 back.
  const weekday = (parseLocalDate(day(0)).getDay() + 6) % 7; // 0 = Monday
  const gymDays = Array.from({ length: 16 }, (_, w) => w)
    .filter((w) => w !== 10 && w !== 11)
    .flatMap((w) => [0, 2, 4].map((d) => -weekday - 7 * w + d))
    .filter((o) => o < 0 && o >= -110);

  // Posted cards get their +1 on goal_posts from reconcileSources() below.
  const card = (id: string, title: string, stage: ContentItem['stage'], order: number, extra: Partial<ContentItem> = {}): ContentItem => ({
    id: `content_${id}`, title, format: 'reel', stage, order, goalId: 'goal_posts', createdAt: at(-30), updatedAt: at(-1), ...extra,
  });
  const posted = (id: string, title: string, offset: number, order: number, extra: Partial<ContentItem> = {}) =>
    card(id, title, 'posted', order, { postedDate: day(offset), updatedAt: at(offset), ...extra });
  const content: ContentItem[] = [
    card('core', '5-minute core finisher', 'idea', 0, { topic: 'Fitness', hook: 'No equipment, no excuses' }),
    card('oats', 'Protein oats 3 ways', 'idea', 1, { topic: 'Food', format: 'carousel' }),
    card('sunday', 'My Sunday reset routine', 'idea', 2, { topic: 'Lifestyle' }),
    card('gymbag', "What's in my gym bag", 'toRecord', 0, { topic: 'Fitness', shotList: 'Bag on bench\nItems one by one\nZip + walk out' }),
    card('legday', 'Leg day: full workout', 'toRecord', 1, { topic: 'Fitness' }),
    card('mealprep', 'Sunday meal prep', 'toEdit', 0, { topic: 'Food', script: 'Intro: 4 meals in 1h…' }),
    card('morning', 'Morning routine (6am)', 'ready', 0, { topic: 'Lifestyle', hook: 'Why I stopped snoozing' }),
    ...Array.from({ length: 9 }, (_, i) => posted(`p${i}`, ['First gym vlog', 'Pantry tour', 'Running shoes review', 'Desk setup', 'Pilates at home', 'Matcha recipe', 'Week in my life', 'Gym outfit haul', 'Stretch routine'][i]!, -100 + i * 11, i, { topic: ['Fitness', 'Food', 'Fitness', 'Lifestyle', 'Fitness', 'Food', 'Lifestyle', 'Fitness', 'Fitness'][i]! })),
  ];

  return reconcileSources({
    content,
    inbox: [
      { id: 'inbox_1', text: 'idea: what I eat in a day, training day vs rest day', createdAt: at(-2) },
      { id: 'inbox_2', text: 'Ask Ana to film the deadlift form video', createdAt: at(0) },
    ],
    settings: { contentGoalId: 'goal_posts', readingGoalId: 'goal_read' },
    books: [
      { id: 'book_atomic', title: 'Atomic Habits', author: 'James Clear', status: 'finished', startedDate: day(-110), finishedDate: day(-90), rating: 5, notes: 'Make it obvious, attractive, easy, satisfying.', goalId: 'goal_read', createdAt: at(-115), updatedAt: at(-90) },
      { id: 'book_body', title: 'The Body Keeps the Score', author: 'Bessel van der Kolk', status: 'finished', startedDate: day(-70), finishedDate: day(-35), rating: 4, notes: 'Finally finished it', goalId: 'goal_read', createdAt: at(-72), updatedAt: at(-35) },
      { id: 'book_peak', title: 'Peak', author: 'Anders Ericsson', status: 'reading', startedDate: day(-12), goalId: 'goal_read', createdAt: at(-12), updatedAt: at(-2) },
      { id: 'book_salt', title: 'Salt, Fat, Acid, Heat', author: 'Samin Nosrat', status: 'want', goalId: 'goal_read', createdAt: at(-20), updatedAt: at(-20) },
      { id: 'book_brand', title: 'Building a StoryBrand', author: 'Donald Miller', status: 'want', goalId: 'goal_read', createdAt: at(-5), updatedAt: at(-5) },
    ],
    plans: [
      { id: 'plan_gym', title: 'Gym', date: day(-112), time: '07:00', endTime: '08:15', type: 'gym', note: 'Mon legs · Wed push · Fri pull', repeat: { weekdays: [1, 3, 5] }, goalId: 'goal_gym', createdAt: at(-112), updatedAt: at(-112) },
      { id: 'plan_record', title: 'Record "What\'s in my gym bag"', date: day(0), time: '13:00', type: 'content', contentId: 'content_gymbag', createdAt: at(-1), updatedAt: at(-1) },
      { id: 'plan_dinner', title: 'Dinner with Ana', date: day(0), time: '20:30', type: 'date', createdAt: at(-3), updatedAt: at(-3) },
      { id: 'plan_mealprep', title: 'Meal prep', date: day(4 - ((parseLocalDate(day(0)).getDay() + 6) % 7) + 2), time: '11:00', type: 'plan', repeat: { weekdays: [0] }, createdAt: at(-20), updatedAt: at(-20) },
      { id: 'plan_call', title: 'Call home', date: day(1), type: 'other', createdAt: at(-1), updatedAt: at(-1) },
    ],
    // Every gym session in the habit log was a ticked plan occurrence on a Mon/Wed/Fri.
    planStates: gymDays.filter((o) => [1, 3, 5].includes(parseLocalDate(day(o)).getDay())).map((o) => ({ id: `plan_gym|${day(o)}`, planId: 'plan_gym', date: day(o), doneAt: at(o) })),
    priorities: [
      { date: day(-1), slots: [{ id: 'prio_y1', text: 'Edit the meal-prep reel' }, { id: 'prio_y2', text: 'Reply to the brand email', doneAt: at(-1) }, null] },
      { date: day(0), slots: [{ id: 'prio_t1', text: 'Plan next week\'s content' }, null, null] },
    ],
    mandala,
    areas: SEED_AREAS.map((a) => ({ ...a })),
    goals,
    entries: [
      // 190 km = 38%
      ...log('goal_run', [[-110, 20], [-95, 25], [-80, 30], [-62, 25], [-45, 30], [-28, 28], [-12, 22], [-3, 10, 'Easy run in the park']]),
      ...log('goal_save', [[-100, 400], [-70, 950], [-40, 1500], [-10, 1900]]),
      // Read 24 books: the +1s come from finished books on the shelf (rebuilt by reconcileSources).
      // Gym check-ins come from the ticked gym plan (rebuilt by reconcileSources).
      // Water: most days, a current streak of 6 days (today not yet).
      ...log('goal_water', [...Array.from({ length: 40 }, (_, i) => -46 + i).filter((o) => o % 9 !== 0 && o < -7), -6, -5, -4, -3, -2, -1].map((o): [number, number] => [o, 1])),
    ],
  });
}
