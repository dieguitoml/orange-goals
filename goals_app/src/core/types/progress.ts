import type { ContentStage } from './content';
import type { Area, Goal, IsoTimestamp, LocalDate, Milestone } from './domain';

export type Pace = 'ahead' | 'onTrack' | 'behind' | 'done' | 'notStarted';

export interface GoalProgress {
  /** Numeric: value in the goal's unit. Milestone: number of milestones done. */
  current: number;
  /** 0–100, clamped, not rounded. */
  percent: number;
  /** 0–100: where a steady pace would be today. */
  expectedPercent: number;
  pace: Pace;
  /** Distance left to the target (never negative), in the goal's unit or milestones. */
  remaining: number;
  /** Finish date at the current average speed. Absent when done or when there is no progress to project. */
  projectedFinish?: LocalDate;
  /** Habit goals only (for them `current` = periods met, `target` = periods in the window). */
  habit?: {
    /** Met / elapsed periods, 0–100. Null until a period has elapsed or been met. Lead with this. */
    adherencePercent: number | null;
    /** Consecutive met periods ending now (or at the previous period while the current one is open). */
    streak: number;
    bestStreak: number;
    /** Check-ins in the current period vs needed; null outside the window. */
    thisPeriod: { done: number; target: number } | null;
  };
}

export interface GoalWithProgress {
  goal: Goal;
  progress: GoalProgress;
}

/** Archived goals are excluded everywhere in summaries. */
export interface AreaSummary {
  area: Area;
  /** Mean percent of the area's goals; 0 when it has none (check `goalCount`). */
  percent: number;
  goalCount: number;
  doneCount: number;
  behindCount: number;
  goals: GoalWithProgress[];
}

export interface UpcomingMilestone {
  goalId: string;
  goalTitle: string;
  areaId: string;
  milestone: Milestone;
  /** Negative when overdue. */
  daysUntil: number;
}

export type ActivityItem = {
  goalId: string;
  goalTitle: string;
  areaId: string;
  at: IsoTimestamp;
} & (
  | { type: 'progress'; entryId: string; date: LocalDate; value: number; unit: string; note?: string }
  | { type: 'milestone'; milestoneId: string; title: string }
  | { type: 'checkIn'; entryId: string; date: LocalDate }
);

export interface Dashboard {
  date: LocalDate;
  /** Mean percent over all non-archived goals. */
  overallPercent: number;
  goalCount: number;
  areas: AreaSummary[];
  /** Furthest behind first. */
  behindGoals: GoalWithProgress[];
  /** Open milestones of active goals that are overdue or due within 30 days, soonest first. */
  upcomingMilestones: UpcomingMilestone[];
  /** The 10 latest, newest first. */
  recentActivity: ActivityItem[];
  /** Cards per board stage. */
  contentCounts: Record<ContentStage, number>;
  /** Thoughts captured and not sorted yet. */
  inboxCount: number;
}

export interface TrendPoint {
  date: LocalDate;
  /** Value at the end of that day (same meaning as `GoalProgress.current`). */
  value: number;
  percent: number;
  expectedPercent: number;
}
