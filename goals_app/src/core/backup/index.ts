import { APP_VERSION } from '../constants';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, type BackupData, type BackupFile, type ImportCounts, type ImportMode, type ImportResult } from '../types';
import { nowIso } from '../utils/dates';
import { DataError } from '../utils/errors';
import { reconcileSources } from '../links';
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
 * Computes the complete data after an import. Merge: existing areas, entries, inbox items and
 * settings are kept; a goal, card or mandala chart is replaced only by a newer `updatedAt`.
 * Replace: the backup is the new data. Either way sources are the truth afterwards: sourced
 * entries are rebuilt from the cards (see core/links) and dangling links are dropped.
 */
export function planImport(incoming: BackupData, existing: BackupData, mode: ImportMode): { data: BackupData; result: ImportResult } {
  const merge = mode === 'merge';
  const pick = <T extends object>(
    items: T[] = [],
    current: T[] = [],
    wins: (item: T, cur: T) => boolean,
    key: (t: T) => string = (t) => (t as unknown as { id: string }).id,
  ): [T[], ImportCounts] => {
    const byKey = new Map(merge ? current.map((c) => [key(c), c]) : []);
    const chosen = items.filter((item) => {
      const cur = byKey.get(key(item));
      return !cur || wins(item, cur);
    });
    for (const c of chosen) byKey.set(key(c), c);
    return [[...byKey.values()], { imported: chosen.length, skipped: items.length - chosen.length }];
  };
  const newer = (a: { updatedAt: string }, b: { updatedAt: string }) => Date.parse(a.updatedAt) > Date.parse(b.updatedAt);
  const [areas, areaCounts] = pick(incoming.areas, existing.areas, () => false);
  const [goals, goalCounts] = pick(incoming.goals, existing.goals, newer);
  const [entries, entryCounts] = pick(incoming.entries, existing.entries, () => false);
  const [content, contentCounts] = pick(incoming.content, existing.content, newer);
  const [inbox, inboxCounts] = pick(incoming.inbox, existing.inbox, () => false);
  const [plans, planCounts] = pick(incoming.plans, existing.plans, newer);
  const [planStates, stateCounts] = pick(incoming.planStates, existing.planStates, () => false);
  const [books, bookCounts] = pick(incoming.books, existing.books, newer);
  const [research, researchCounts] = pick(incoming.research, existing.research, newer);
  const [movements, movementCounts] = pick(incoming.movements, existing.movements, newer);
  const [tasks, taskCounts] = pick(incoming.tasks, existing.tasks, newer);
  const [priorities, priorityCounts] = pick(incoming.priorities, existing.priorities, () => false, (d) => d.date);
  const current = merge ? existing.mandala : undefined;
  const takeMandala = !!incoming.mandala && (!current || newer(incoming.mandala, current));
  const mandala = takeMandala ? incoming.mandala : current;
  const settings = merge ? { ...incoming.settings, ...existing.settings } : { ...incoming.settings };
  return {
    data: reconcileSources({ areas, goals, entries, content, inbox, settings, plans, planStates, priorities, books, tasks, research, movements, ...(mandala ? { mandala } : {}) }),
    result: {
      mode,
      areas: areaCounts,
      goals: goalCounts,
      entries: entryCounts,
      mandala: { imported: takeMandala ? 1 : 0, skipped: incoming.mandala && !takeMandala ? 1 : 0 },
      content: contentCounts,
      inbox: inboxCounts,
      plans: planCounts,
      planStates: stateCounts,
      priorities: priorityCounts,
      books: bookCounts,
      tasks: taskCounts,
      research: researchCounts,
      movements: movementCounts,
    },
  };
}
