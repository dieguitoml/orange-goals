/**
 * goals_app: local-first goal tracking data layer.
 *
 *   import { backend } from 'goals_app';
 *   await backend.initializeApp(); // once at startup
 *
 * See docs/SERVICE_API.md for the full API.
 */
import type { GoalsBackend } from './api';
import { GoalsDB } from './data/database';
import { createDexieBackend } from './data/dexieBackend';
import { createSharing, type Sharing } from './sync/sharing';

/** The real backend, storing in this browser's IndexedDB. */
const db = new GoalsDB();
export const backend: GoalsBackend = createDexieBackend(db, { seedDemo: true });

/** Optional: shares the content board, research and money with someone else through Dexie Cloud. The address is public. */
export const sharing: Sharing = createSharing(db, backend, { databaseUrl: 'https://z31itk6yd.dexie.cloud' });

export type { ClearDemoResult, DemoStatus, GoalsBackend, InitializeResult, StorageEstimate } from './api';
export * from './core/types';
export * from './core/constants';
export * from './core/utils';
export * from './core/progress';
export { summarizeMoney } from './core/money';
export { emptyMandala } from './core/mandala';
export { createDexieBackend, type DexieBackendOptions } from './data/dexieBackend';
export { GoalsDB } from './data/database';
export type { Sharing, SharingPhase, SharingPrompt, SharingState } from './sync/sharing';
export { createMemoryBackend, type MemoryBackendOptions } from './mock/memoryBackend';
export { createDemoData } from './mock/demoData';
