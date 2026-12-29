import Dexie, { type Table } from 'dexie';
import type { StorageEstimate } from '../api';
import { DEFAULT_DB_NAME } from '../core/constants';
import type { Area, Book, ContentItem, DailyPriorities, Goal, InboxItem, Movement, Plan, PlanState, ProgressEntry, Research, Task } from '../core/types';

/**
 * The browser's IndexedDB is the app's storage: it is a static site without a server. The
 * content board and research can also be mirrored in a shared space (src/sync), but this database stays the one the app uses.
 * NEVER edit a published schema version; add `this.version(n + 1)` with an upgrade instead.
 */
export class GoalsDB extends Dexie {
  areas!: Table<Area, string>;
  goals!: Table<Goal, string>;
  entries!: Table<ProgressEntry, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  content!: Table<ContentItem, string>;
  inbox!: Table<InboxItem, string>;
  plans!: Table<Plan, string>;
  planStates!: Table<PlanState, string>;
  priorities!: Table<DailyPriorities, string>;
  books!: Table<Book, string>;
  tasks!: Table<Task, string>;
  research!: Table<Research, string>;
  movements!: Table<Movement, string>;
  /** Sharing: each shared record as it was when this device last matched the shared space. */
  syncBase!: Table<{ table: string; id: string; fields: Record<string, unknown> }, [string, string]>;

  constructor(name: string = DEFAULT_DB_NAME) {
    super(name);
    this.version(1).stores({
      areas: 'id',
      goals: 'id, areaId',
      entries: 'id, goalId, [goalId+date]',
      meta: 'key',
    });
    // v2: content board + capture inbox. Additive: existing tables are untouched.
    this.version(2).stores({ content: 'id, stage, goalId', inbox: 'id, createdAt' });
    // v3: calendar (plans + per-occurrence states) and daily priorities.
    this.version(3).stores({ plans: 'id, date, goalId, contentId', planStates: 'id, planId', priorities: 'date' });
    // v4: bookshelf.
    this.version(4).stores({ books: 'id, status, goalId' });
    // v5: sharing (src/sync).
    this.version(5).stores({ syncBase: '[table+id], table' });
    // v6: daily tasks. The calendar, briefly shared in v5, no longer is.
    this.version(6)
      .stores({ tasks: 'id' })
      .upgrade((tx) => tx.table('syncBase').where('table').anyOf('plans', 'planStates').delete());
    // v7: research notes, shared like the content board.
    this.version(7).stores({ research: 'id' });
    // v8: income and expenses.
    this.version(8).stores({ movements: 'id' });
    // v9: they are private; for a few hours, v8 shared them.
    this.version(9).upgrade((tx) => tx.table('syncBase').where('table').equals('movements').delete());
  }
}

/**
 * Asks the browser not to evict the data under storage pressure. Safari clears the storage of
 * sites unused for 7 days unless the app is on the home screen, so JSON backups still matter.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function getStorageEstimate(): Promise<StorageEstimate> {
  try {
    const storage = globalThis.navigator?.storage;
    const { usage, quota } = (await storage?.estimate?.()) ?? {};
    return { usage: usage ?? null, quota: quota ?? null, persisted: (await storage?.persisted?.()) ?? null };
  } catch {
    return { usage: null, quota: null, persisted: null };
  }
}
