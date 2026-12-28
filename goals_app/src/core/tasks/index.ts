/** Pure rules for the daily tasks on Today. */
import type { LocalDate, Task, TaskInput, TaskPatch } from '../types';
import { nowIso, today } from '../utils/dates';
import { createId } from '../utils/ids';
import { localDateSchema, taskInputSchema, taskPatchSchema, taskSchema } from '../validation';

export function buildTask(input: TaskInput): Task {
  const { title, daily = false } = taskInputSchema.parse(input);
  const now = nowIso();
  return taskSchema.parse({ id: createId('task'), title, daily, createdAt: now, updatedAt: now });
}

export function patchTask(task: Task, patch: TaskPatch): Task {
  const next = { ...task, ...taskPatchSchema.parse(patch), updatedAt: nowIso() };
  // Done on an earlier day means nothing for a daily task; it must not count once it stops repeating.
  if (task.daily && !next.daily && next.doneDate !== today()) delete next.doneDate;
  return taskSchema.parse(next);
}

export function toggleTask(task: Task, date: LocalDate): Task {
  const { doneDate, ...rest } = task;
  return taskSchema.parse({ ...rest, ...(doneDate === localDateSchema.parse(date) ? {} : { doneDate: date }), updatedAt: nowIso() });
}

/** What `date` shows: daily tasks always, the others until the day they are done. Oldest first. */
export const tasksOn = (tasks: readonly Task[], date: LocalDate): Task[] =>
  tasks.filter((t) => t.daily || !t.doneDate || t.doneDate === date).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
