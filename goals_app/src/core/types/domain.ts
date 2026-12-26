/** Calendar date in the user's local calendar, `YYYY-MM-DD`. */
export type LocalDate = string;
/** UTC instant, ISO 8601. */
export type IsoTimestamp = string;

export interface Area {
  id: string;
  name: string;
  emoji: string;
  /** `#RRGGBB` */
  color: string;
  order: number;
}

export type GoalStatus = 'active' | 'done' | 'archived';
/** Room for future kinds ('habit', 'journal'): add a member to the `Goal` union. */
export type GoalKind = 'numeric' | 'milestone';
/** sum: entries are increments. latest: entries are readings of the current value. */
export type Aggregation = 'sum' | 'latest';

interface GoalBase {
  id: string;
  areaId: string;
  title: string;
  why?: string;
  startDate: LocalDate;
  deadline: LocalDate;
  status: GoalStatus;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface NumericGoal extends GoalBase {
  kind: 'numeric';
  unit: string;
  startValue: number;
  targetValue: number;
  aggregation: Aggregation;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate?: LocalDate;
  doneAt?: IsoTimestamp;
  order: number;
}

export interface MilestoneGoal extends GoalBase {
  kind: 'milestone';
  /** Always sorted by `order` (0..n-1). */
  milestones: Milestone[];
}

export type Goal = NumericGoal | MilestoneGoal;

/** What wrote an entry automatically. Absent = logged by hand. */
export interface EntrySource {
  type: 'content' | 'plan' | 'book';
  id: string;
  /** The occurrence of a repeating plan. */
  date?: LocalDate;
}

/** A logged value of a numeric goal. */
export interface ProgressEntry {
  id: string;
  goalId: string;
  date: LocalDate;
  value: number;
  note?: string;
  loggedAt: IsoTimestamp;
  /** Set on entries written by a linked card / plan / book. Those are read-only: undo them from the source. */
  source?: EntrySource;
}
