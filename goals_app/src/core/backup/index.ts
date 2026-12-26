import { APP_VERSION } from '../constants';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, type BackupData, type BackupFile, type ImportCounts, type ImportMode, type ImportResult } from '../types';
import { nowIso } from '../utils/dates';
import { DataError } from '../utils/errors';
import { backupFileSchema } from '../validation';

export function buildBackup(data: BackupData): BackupFile {
  return { format: BACKUP_FORMAT, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: nowIso(), appVersion: APP_VERSION, data };
}

/**
 * Upgrades from schema version N to N+1, keyed by N. When BACKUP_SCHEMA_VERSION goes up, add the
 * step here so that old files stay importable.
 */
const UPGRADES: Record<number, (file: Record<string, unknown>) => Record<string, unknown>> = {};

/** Validates a backup (object or JSON text) completely, before anything is written. */
export function parseBackup(input: unknown): BackupFile {
  let raw = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch (cause) {
      throw new DataError('VALIDATION', 'The file is not valid JSON', undefined, { cause });
    }
  }
  let file = raw as Record<string, unknown> | null | undefined;
  if (typeof file !== 'object' || file === null || file.format !== BACKUP_FORMAT) throw new DataError('VALIDATION', 'The file is not a goals backup');
  if (typeof file.schemaVersion === 'number' && file.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new DataError('VALIDATION', 'The backup was made by a newer version of the app. Update the app first');
  }
  for (let v = file.schemaVersion as number, upgrade = UPGRADES[v]; upgrade; upgrade = UPGRADES[++v]) {
    file = { ...upgrade(file), schemaVersion: v + 1 };
  }
  return backupFileSchema.parse(file);
}

/**
 * Decides which records of a backup to write. In merge mode an existing record is only replaced
 * by a goal (or mandala chart) with a newer `updatedAt`; areas and entries that already exist are kept as they are.
 */
export function planImport(incoming: BackupData, existing: BackupData, mode: ImportMode): { write: BackupData; result: ImportResult } {
  const pick = <T extends { id: string }>(items: T[], current: T[], wins: (item: T, cur: T) => boolean): [T[], ImportCounts] => {
    const byId = new Map(mode === 'merge' ? current.map((c) => [c.id, c]) : []);
    const chosen = items.filter((item) => {
      const cur = byId.get(item.id);
      return !cur || wins(item, cur);
    });
    return [chosen, { imported: chosen.length, skipped: items.length - chosen.length }];
  };
  const [areas, areaCounts] = pick(incoming.areas, existing.areas, () => false);
  const [goals, goalCounts] = pick(incoming.goals, existing.goals, (a, b) => Date.parse(a.updatedAt) > Date.parse(b.updatedAt));
  const [entries, entryCounts] = pick(incoming.entries, existing.entries, () => false);
  const current = mode === 'merge' ? existing.mandala : undefined;
  const mandala = incoming.mandala && (!current || Date.parse(incoming.mandala.updatedAt) > Date.parse(current.updatedAt)) ? incoming.mandala : undefined;
  return {
    write: { areas, goals, entries, ...(mandala ? { mandala } : {}) },
    result: {
      mode,
      areas: areaCounts,
      goals: goalCounts,
      entries: entryCounts,
      mandala: { imported: mandala ? 1 : 0, skipped: incoming.mandala && !mandala ? 1 : 0 },
    },
  };
}
