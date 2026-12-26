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

/** The real backend, storing in this browser's IndexedDB. */
export const backend: GoalsBackend = createDexieBackend(new GoalsDB(), { seedDemo: true });

export type { ClearDemoResult, DemoStatus, GoalsBackend, InitializeResult, StorageEstimate } from './api';
export * from './core/types';
export * from './core/constants';
export * from './core/utils';
export * from './core/progress';
export { emptyMandala } from './core/mandala';
export { createDexieBackend, type DexieBackendOptions } from './data/dexieBackend';
export { GoalsDB } from './data/database';
export { createMemoryBackend, type MemoryBackendOptions } from './mock/memoryBackend';
export { createDemoData } from './mock/demoData';
