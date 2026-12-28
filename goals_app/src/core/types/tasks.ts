import type { IsoTimestamp, LocalDate } from './domain';

/** A small to-do on Today. Daily ones start over every day; the others stay until they are done. */
export interface Task {
  id: string;
  title: string;
  daily: boolean;
  /** The last day it was ticked: it is done on that day only. */
  doneDate?: LocalDate;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface TaskInput {
  title: string;
  daily?: boolean;
}

export type TaskPatch = Partial<TaskInput>;
