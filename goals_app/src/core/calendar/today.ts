import { computeGoalProgress, asOf } from '../progress';
import { sortContent } from '../content';
import { tasksOn } from '../tasks';
import type { BackupData, GoalWithProgress, LocalDate, Today, UpcomingMilestone } from '../types';
import { addDays, daysBetween } from '../utils/dates';
import { emptyPriorities, expandPlans, undone } from './index';

/** Everything the Today screen needs for `date`, from the full data. */
export function buildToday(data: BackupData, date: LocalDate): Today {
  const { goals, entries, content = [], inbox = [], plans = [], planStates = [], priorities = [], tasks = [] } = data;
  const day = priorities.find((p) => p.date === date) ?? emptyPriorities(date);
  const yesterday = priorities.find((p) => p.date === addDays(date, -1));
  const active = goals.filter((g) => g.status === 'active');

  const milestonesDue: UpcomingMilestone[] = active.flatMap((g) =>
    g.kind !== 'milestone'
      ? []
      : g.milestones.flatMap((m) =>
          !m.doneAt && m.dueDate && m.dueDate <= date ? [{ goalId: g.id, goalTitle: g.title, areaId: g.areaId, milestone: m, daysUntil: daysBetween(date, m.dueDate) }] : [],
        ),
  ).sort((a, b) => a.daysUntil - b.daysUntil);

  const habitsDue: GoalWithProgress[] = active.flatMap((g) => {
    if (g.kind !== 'habit' || date < g.startDate || date > g.deadline) return [];
    const then = asOf(g, entries.filter((e) => e.goalId === g.id), date);
    const progress = computeGoalProgress(then.goal, then.entries, date);
    const now = progress.habit?.thisPeriod;
    return now && now.done < now.target ? [{ goal: g, progress }] : [];
  });

  const board = sortContent(content);
  return {
    date,
    plans: expandPlans(plans, planStates, date, date),
    priorities: day.slots,
    carryOver: undone(yesterday).filter((y) => !day.slots.some((s) => s?.text === y.text)),
    tasks: tasksOn(tasks, date),
    contentToRecord: board.filter((c) => c.stage === 'toRecord'),
    contentToEdit: board.filter((c) => c.stage === 'toEdit'),
    milestonesDue,
    habitsDue,
    inboxCount: inbox.length,
  };
}
