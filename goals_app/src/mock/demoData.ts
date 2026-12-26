import { SEED_AREAS } from '../core/constants';
import type { BackupData, Goal, Mandala, ProgressEntry } from '../core/types';
import { addDays, parseLocalDate, today } from '../core/utils/dates';

/** Realistic demo content, relative to today so that it always looks current. */
export function createDemoData(): BackupData {
  const day = (offset: number) => addDays(today(), offset);
  const at = (offset: number) => new Date(parseLocalDate(day(offset)).getTime() + 9 * 3_600_000).toISOString();
  const started = { startDate: day(-120), deadline: day(245), status: 'active' as const, createdAt: at(-120), updatedAt: at(-1) };

  const goals: Goal[] = [
    { ...started, id: 'goal_run', areaId: 'area_health', title: 'Run 500 km', why: 'Feel strong and sleep better', kind: 'numeric', unit: 'km', startValue: 0, targetValue: 500, aggregation: 'sum' },
    { ...started, id: 'goal_save', areaId: 'area_money', title: 'Save €5k', why: 'A cushion for the move', kind: 'numeric', unit: '€', startValue: 0, targetValue: 5000, aggregation: 'latest' },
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

  return {
    mandala,
    areas: SEED_AREAS.map((a) => ({ ...a })),
    goals,
    entries: [
      // 190 km = 38%
      ...log('goal_run', [[-110, 20], [-95, 25], [-80, 30], [-62, 25], [-45, 30], [-28, 28], [-12, 22], [-3, 10, 'Easy run in the park']]),
      ...log('goal_save', [[-100, 400], [-70, 950], [-40, 1500], [-10, 1900]]),
      ...log('goal_read', [[-90, 1], [-35, 1, 'Finally finished it']]),
    ],
  };
}
