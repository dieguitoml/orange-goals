import { RECENT_ACTIVITY_LIMIT, UPCOMING_MILESTONE_DAYS } from '../constants';
import { ALL_CONTENT_STAGES, type ActivityItem, type Area, type AreaSummary, type BackupData, type ContentStage, type Dashboard, type Goal, type GoalWithProgress, type LocalDate, type ProgressEntry, type UpcomingMilestone } from '../types';
import { sortAreas, sortGoals } from '../goals';
import { daysBetween, today } from '../utils/dates';
import { localDateSchema } from '../validation';
import { asOf, computeGoalProgress } from './compute';

interface GoalRecord {
  goal: Goal;
  entries: ProgressEntry[];
}

/**
 * Without a date: everything recorded so far, measured against today. With a date: the state at
 * the end of that day.
 */
function atDate(record: GoalRecord, date: LocalDate | undefined): GoalRecord {
  return date === undefined ? record : asOf(record.goal, record.entries, localDateSchema.parse(date));
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function groupRecords(goals: Goal[], entries: ProgressEntry[], date: LocalDate | undefined): GoalRecord[] {
  return sortGoals(goals.filter((g) => g.status !== 'archived')).map((goal) =>
    atDate({ goal, entries: entries.filter((e) => e.goalId === goal.id) }, date),
  );
}

export function buildGoalProgress(goal: Goal, entries: ProgressEntry[], date?: LocalDate) {
  const then = atDate({ goal, entries }, date);
  return computeGoalProgress(then.goal, then.entries, date ?? today());
}

function summarizeArea(area: Area, goals: GoalWithProgress[]): AreaSummary {
  return {
    area,
    percent: mean(goals.map((g) => g.progress.percent)),
    goalCount: goals.length,
    doneCount: goals.filter((g) => g.progress.pace === 'done').length,
    behindCount: goals.filter((g) => g.progress.pace === 'behind').length,
    goals,
  };
}

export function buildAreaSummary(area: Area, goals: Goal[], entries: ProgressEntry[], date?: LocalDate): AreaSummary {
  const records = groupRecords(goals.filter((g) => g.areaId === area.id), entries, date);
  return summarizeArea(area, records.map((r) => ({ goal: r.goal, progress: computeGoalProgress(r.goal, r.entries, date ?? today()) })));
}

export function buildDashboard({ areas, goals, entries, content = [], inbox = [] }: BackupData, date?: LocalDate): Dashboard {
  const records = groupRecords(goals, entries, date);
  const day = date ?? today();
  const all = records.map((r) => ({ goal: r.goal, progress: computeGoalProgress(r.goal, r.entries, day) }));
  const lag = ({ progress }: GoalWithProgress) => progress.expectedPercent - progress.percent;
  return {
    date: day,
    overallPercent: mean(all.map((g) => g.progress.percent)),
    goalCount: all.length,
    areas: sortAreas(areas).map((area) => summarizeArea(area, all.filter((g) => g.goal.areaId === area.id))),
    behindGoals: all.filter((g) => g.progress.pace === 'behind').sort((a, b) => lag(b) - lag(a)),
    upcomingMilestones: records.flatMap((r) => upcomingMilestones(r.goal, day)).sort((a, b) => a.daysUntil - b.daysUntil),
    recentActivity: records
      .flatMap(activity)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, RECENT_ACTIVITY_LIMIT),
    contentCounts: Object.fromEntries(ALL_CONTENT_STAGES.map((stage) => [stage, content.filter((c) => c.stage === stage).length])) as Record<ContentStage, number>,
    inboxCount: inbox.length,
  };
}

function upcomingMilestones(goal: Goal, day: LocalDate): UpcomingMilestone[] {
  if (goal.kind !== 'milestone' || goal.status !== 'active') return [];
  return goal.milestones.flatMap((milestone) => {
    if (milestone.doneAt || !milestone.dueDate) return [];
    const daysUntil = daysBetween(day, milestone.dueDate);
    return daysUntil > UPCOMING_MILESTONE_DAYS ? [] : { goalId: goal.id, goalTitle: goal.title, areaId: goal.areaId, milestone, daysUntil };
  });
}

function activity({ goal, entries }: GoalRecord): ActivityItem[] {
  const source = { goalId: goal.id, goalTitle: goal.title, areaId: goal.areaId };
  if (goal.kind === 'numeric') {
    return entries.map(({ id, date, value, note, loggedAt }) => ({
      ...source,
      type: 'progress',
      at: loggedAt,
      entryId: id,
      date,
      value,
      unit: goal.unit,
      ...(note ? { note } : {}),
    }));
  }
  if (goal.kind === 'habit') return entries.map(({ id, date, loggedAt }) => ({ ...source, type: 'checkIn', at: loggedAt, entryId: id, date }));
  return goal.milestones.flatMap(({ id, title, doneAt }): ActivityItem[] => (doneAt ? [{ ...source, type: 'milestone', at: doneAt, milestoneId: id, title }] : []));
}
