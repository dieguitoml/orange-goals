import { ZodError } from 'zod';

export type DataErrorCode = 'NOT_FOUND' | 'VALIDATION' | 'CONFLICT' | 'QUOTA' | 'OFFLINE' | 'DB';

/** Typed error for every failure surfaced by the backend. */
export class DataError extends Error {
  constructor(
    readonly code: DataErrorCode,
    message: string,
    readonly details?: unknown,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'DataError';
  }
}

export function isDataError(e: unknown): e is DataError {
  return e instanceof DataError;
}

/** `path: message` strings, ready to show or log. */
export function formatZodIssues(error: ZodError): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message));
}

/** Maps any thrown value to a DataError with a stable code. */
export function toDataError(e: unknown, context: string): DataError {
  if (e instanceof DataError) return e;
  // Dexie knows a DOM error that is also called "DataError", so it wraps ours when one is thrown
  // inside a transaction. Unwrap it to keep the original code.
  const wrapped = (e as { inner?: unknown } | undefined)?.inner;
  if (wrapped instanceof DataError) return wrapped;
  if (e instanceof ZodError) {
    const issues = formatZodIssues(e);
    return new DataError('VALIDATION', `${context}: ${issues[0] ?? 'invalid data'}`, issues, { cause: e });
  }
  const err = e as { name?: string; message?: string; inner?: { name?: string } } | undefined;
  const names = [err?.name, err?.inner?.name];
  if (names.includes('QuotaExceededError')) return new DataError('QUOTA', `${context}: device storage is full`, undefined, { cause: e });
  if (names.includes('ConstraintError')) return new DataError('CONFLICT', `${context}: record already exists`, undefined, { cause: e });
  return new DataError('DB', `${context}: ${err?.message ?? String(e)}`, undefined, { cause: e });
}

/** Runs an async operation and normalizes errors. */
export async function guard<T>(context: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw toDataError(e, context);
  }
}
