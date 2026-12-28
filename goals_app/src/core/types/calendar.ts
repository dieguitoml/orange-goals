import type { Task } from './tasks';
import type { ContentItem } from './content';
import type { IsoTimestamp, LocalDate } from './domain';
import type { GoalWithProgress, UpcomingMilestone } from './progress';

export const PLAN_TYPES = ['gym', 'date', 'plan', 'content', 'other'] as const;
export type PlanType = (typeof PLAN_TYPES)[number];

/** Repeats on these weekdays (0 = Sunday … 6 = Saturday) from `Plan.date`, until `until` (inclusive). */
export interface PlanRepeat {
  weekdays: number[];
  until?: LocalDate;
}

/** Something planned for a day: gym, a date, a plan. Repeating plans are one record; occurrences are computed. */
export interface Plan {
  id: string;
  title: string;
  /** The day, or the first occurrence of a repeating plan. */
  date: LocalDate;
  /** `HH:mm`, 24h. Untimed plans sort first. */
  time?: string;
  endTime?: string;
  type: PlanType;
  note?: string;
  repeat?: PlanRepeat;
  /** Ticking an occurrence counts toward this goal (a habit check-in, or +1). */
  goalId?: string;
  /** Opening the plan opens this content card (display link only). */
  contentId?: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface PlanInput {
  title: string;
  date: LocalDate;
  time?: string;
  endTime?: string;
  /** Default `plan`. */
  type?: PlanType;
  note?: string;
  repeat?: PlanRepeat;
  goalId?: string;
  contentId?: string;
}

/** Applies to the whole series. `null` clears a field. */
export interface PlanPatch {
  title?: string;
  date?: LocalDate;
  time?: string | null;
  endTime?: string | null;
  type?: PlanType;
  note?: string | null;
  repeat?: PlanRepeat | null;
  goalId?: string | null;
  contentId?: string | null;
}

/** Done/skipped state of one occurrence. `id` = `${planId}|${date}`. */
export interface PlanState {
  id: string;
  planId: string;
  date: LocalDate;
  doneAt?: IsoTimestamp;
  skipped?: boolean;
}

export interface PlanOccurrence {
  plan: Plan;
  date: LocalDate;
  done: boolean;
  skipped: boolean;
}

export interface PriorityItem {
  id: string;
  text: string;
  doneAt?: IsoTimestamp;
}

/** Up to three priorities for a day; `slots` always has 3 entries (null = empty). */
export interface DailyPriorities {
  date: LocalDate;
  slots: (PriorityItem | null)[];
}

export interface Today {
  date: LocalDate;
  /** Sorted: untimed first, then by time. */
  plans: PlanOccurrence[];
  priorities: (PriorityItem | null)[];
  /** Yesterday's priorities that weren't done, to carry over with one tap. */
  carryOver: PriorityItem[];
  /** Daily tasks and those still to do; done on this day when `doneDate === date`. */
  tasks: Task[];
  contentToRecord: ContentItem[];
  contentToEdit: ContentItem[];
  /** Open milestones of active goals due today or overdue. */
  milestonesDue: UpcomingMilestone[];
  /** Active habits not yet met this period (daily: not checked in today). */
  habitsDue: GoalWithProgress[];
  inboxCount: number;
}
