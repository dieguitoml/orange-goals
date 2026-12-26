/** Pure rules for the bookshelf. Finishing a linked book adds +1 (core/links). */
import type { AppSettings, Book, BookInput, BookPatch, BookStatus } from '../types';
import { nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { createId } from '../utils/ids';
import { assertNotFutureSource } from '../links';
import { bookInputSchema, bookPatchSchema, bookSchema, bookStatusSchema, localDateSchema } from '../validation';

const ORDER: Record<BookStatus, number> = { reading: 0, want: 1, finished: 2 };

/** Reading first, then want to read (newest added first), then finished (latest first). */
export const sortBooks = (books: Book[]): Book[] =>
  [...books].sort(
    (a, b) =>
      ORDER[a.status] - ORDER[b.status] ||
      (b.finishedDate ?? '').localeCompare(a.finishedDate ?? '') ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );

function withoutNulls<T extends object>(record: T, patch: object): T {
  const out = { ...record } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function buildBook(input: BookInput, settings: AppSettings): Book {
  const { goalId, status = 'want', ...rest } = bookInputSchema.parse(input);
  const linked = goalId === null ? undefined : (goalId ?? settings.readingGoalId);
  const now = nowIso();
  return bookSchema.parse({ ...rest, id: createId('book'), status, ...(status === 'reading' ? { startedDate: today() } : {}), ...(linked ? { goalId: linked } : {}), createdAt: now, updatedAt: now });
}

export function patchBook(book: Book, patch: BookPatch): Book {
  const parsed = bookPatchSchema.parse(patch);
  if (parsed.finishedDate !== undefined) {
    if (book.status !== 'finished') throw new DataError('VALIDATION', 'Only finished books have a finish date');
    assertNotFutureSource(parsed.finishedDate);
  }
  return bookSchema.parse({ ...withoutNulls(book, parsed), updatedAt: nowIso() });
}

/** Moves a book along the shelf. Finishing dates it (default today, never future); leaving finished clears the date. */
export function setStatus(book: Book, status: BookStatus, date?: string): Book {
  const next: Book = { ...book, status: bookStatusSchema.parse(status), updatedAt: nowIso() };
  const day = date === undefined ? undefined : localDateSchema.parse(date);
  if (day) assertNotFutureSource(day);
  if (status === 'finished') next.finishedDate = day ?? (book.status === 'finished' ? book.finishedDate! : today());
  else delete next.finishedDate;
  if (status === 'reading' && !next.startedDate) next.startedDate = day ?? today();
  return bookSchema.parse(next);
}
