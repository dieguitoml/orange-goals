import Dexie, { type Table } from 'dexie';
import type { StorageEstimate } from '../api';
import { DEFAULT_DB_NAME } from '../core/constants';
import type { Area, Goal, ProgressEntry } from '../core/types';

/**
 * The browser's IndexedDB is the only storage: the app is a static site without a server.
 * NEVER edit a published schema version; add `this.version(n + 1)` with an upgrade instead.
 */
export class GoalsDB extends Dexie {
  areas!: Table<Area, string>;
  goals!: Table<Goal, string>;
  entries!: Table<ProgressEntry, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name: string = DEFAULT_DB_NAME) {
    super(name);
    this.version(1).stores({
      areas: 'id',
      goals: 'id, areaId',
      entries: 'id, goalId, [goalId+date]',
      meta: 'key',
    });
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
