import type { Aggregation, GoalStatus, HabitFrequency, LocalDate } from './domain';

export interface AreaInput {
  name: string;
  emoji: string;
  color: string;
  /** Defaults to last. */
  order?: number;
}
export type AreaPatch = Partial<AreaInput>;

interface GoalInputBase {
  areaId: string;
  title: string;
  why?: string;
  /** Defaults to today. */
  startDate?: LocalDate;
  /** Defaults to 2027-12-31 (or the end of the start year, when that is later). */
  deadline?: LocalDate;
}

export interface NumericGoalInput extends GoalInputBase {
  kind: 'numeric';
  unit: string;
  /** Defaults to 0. */
  startValue?: number;
  targetValue: number;
  aggregation: Aggregation;
}

export interface MilestoneInput {
  title: string;
  dueDate?: LocalDate;
}

export interface MilestoneGoalInput extends GoalInputBase {
  kind: 'milestone';
  milestones?: MilestoneInput[];
}

export interface HabitGoalInput extends GoalInputBase {
  kind: 'habit';
  frequency: HabitFrequency;
}

export type GoalInput = NumericGoalInput | MilestoneGoalInput | HabitGoalInput;

/** `kind` cannot change. The numeric fields are only accepted on numeric goals. `null` clears `why`. */
export interface GoalPatch {
  areaId?: string;
  title?: string;
  why?: string | null;
  startDate?: LocalDate;
  deadline?: LocalDate;
  status?: GoalStatus;
  unit?: string;
  startValue?: number;
  targetValue?: number;
  aggregation?: Aggregation;
  /** Habit goals only. */
  frequency?: HabitFrequency;
}

export interface MilestonePatch {
  title?: string;
  /** `null` clears it. */
  dueDate?: LocalDate | null;
}

export interface EntryInput {
  /** Defaults to today. Future dates are rejected. */
  date?: LocalDate;
  value: number;
  note?: string;
}

export interface EntryPatch {
  date?: LocalDate;
  value?: number;
  /** `null` clears it. */
  note?: string | null;
}

export interface GoalFilter {
  areaId?: string;
  status?: GoalStatus;
}

/** Inclusive on both ends. */
export interface EntryRange {
  from?: LocalDate;
  to?: LocalDate;
}
