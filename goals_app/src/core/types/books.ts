import type { IsoTimestamp, LocalDate } from './domain';

export const BOOK_STATUSES = ['want', 'reading', 'finished'] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export interface Book {
  id: string;
  title: string;
  author?: string;
  status: BookStatus;
  /** Set when it moves to `reading` (kept afterwards). */
  startedDate?: LocalDate;
  /** Set exactly while `finished`. */
  finishedDate?: LocalDate;
  /** 1–5. */
  rating?: number;
  notes?: string;
  /** Finishing adds +1 to this goal (e.g. "Read 24 books"). */
  goalId?: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface BookInput {
  title: string;
  author?: string;
  /** Default `want`. Use `setBookStatus` to finish (so the date and +1 are handled). */
  status?: Exclude<BookStatus, 'finished'>;
  rating?: number;
  notes?: string;
  /** Default: `settings.readingGoalId`. `null` = none. */
  goalId?: string | null;
}

/** `null` clears. `startedDate`/`finishedDate` correct the dates (finishedDate only while finished). */
export interface BookPatch {
  title?: string;
  author?: string | null;
  rating?: number | null;
  notes?: string | null;
  goalId?: string | null;
  startedDate?: LocalDate | null;
  finishedDate?: LocalDate;
}

export interface BookFilter {
  status?: BookStatus;
}
