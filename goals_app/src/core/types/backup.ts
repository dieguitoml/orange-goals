import type { Area, Goal, IsoTimestamp, ProgressEntry } from './domain';

export const BACKUP_FORMAT = 'goals-app-backup';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupData {
  areas: Area[];
  goals: Goal[];
  entries: ProgressEntry[];
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: IsoTimestamp;
  appVersion: string;
  data: BackupData;
}

/** replace: wipe, then restore. merge: add to the existing data (see docs/SERVICE_API.md). */
export type ImportMode = 'replace' | 'merge';

export interface ImportCounts {
  imported: number;
  skipped: number;
}

export interface ImportResult {
  mode: ImportMode;
  areas: ImportCounts;
  goals: ImportCounts;
  entries: ImportCounts;
}
