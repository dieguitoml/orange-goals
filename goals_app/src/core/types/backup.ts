import type { Area, Goal, IsoTimestamp, ProgressEntry } from './domain';
import type { Book } from './books';
import type { DailyPriorities, Plan, PlanState } from './calendar';
import type { AppSettings, ContentItem, InboxItem } from './content';
import type { Mandala } from './mandala';
import type { Movement } from './money';
import type { Research } from './research';
import type { Task } from './tasks';

export const BACKUP_FORMAT = 'goals-app-backup';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupData {
  areas: Area[];
  goals: Goal[];
  entries: ProgressEntry[];
  /** Absent when there is no chart, and in backups made before the chart existed. */
  mandala?: Mandala;
  /** The optional collections below are absent in backups made before they existed. */
  content?: ContentItem[];
  inbox?: InboxItem[];
  settings?: AppSettings;
  plans?: Plan[];
  planStates?: PlanState[];
  priorities?: DailyPriorities[];
  books?: Book[];
  tasks?: Task[];
  research?: Research[];
  movements?: Movement[];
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
  mandala: ImportCounts;
  content: ImportCounts;
  inbox: ImportCounts;
  plans: ImportCounts;
  planStates: ImportCounts;
  priorities: ImportCounts;
  books: ImportCounts;
  tasks: ImportCounts;
  research: ImportCounts;
  movements: ImportCounts;
}
