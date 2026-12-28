/** Pure rules for the content board and the capture inbox, shared by both backends. */
import { ALL_CONTENT_STAGES, type AppSettings, type ContentInput, type ContentItem, type ContentPatch, type ContentStage, type InboxItem, type MoveContentOptions, type SettingsPatch } from '../types';
import { nowIso, today } from '../utils/dates';
import { DataError } from '../utils/errors';
import { createId } from '../utils/ids';
import { assertNotFutureSource } from '../links';
import { captureTextSchema, contentInputSchema, contentPatchSchema, contentSchema, inboxItemSchema, moveContentOptionsSchema, settingsPatchSchema, settingsSchema } from '../validation';

const stageIndex = (s: ContentStage) => ALL_CONTENT_STAGES.indexOf(s);

/** Board order: by stage, then position. */
export const sortContent = (items: ContentItem[]): ContentItem[] =>
  [...items].sort((a, b) => stageIndex(a.stage) - stageIndex(b.stage) || a.order - b.order || a.createdAt.localeCompare(b.createdAt));

function withoutNulls<T extends object>(record: T, patch: object): T {
  const out = { ...record } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export function buildContent(input: ContentInput, settings: AppSettings, all: ContentItem[]): ContentItem {
  const { goalId, author = settings.me, stage = 'idea', format = 'reel', ...rest } = contentInputSchema.parse(input);
  const linked = goalId === null ? undefined : (goalId ?? settings.contentGoalId);
  const now = nowIso();
  return contentSchema.parse({
    ...rest,
    id: createId('content'),
    format,
    stage,
    ...(author ? { author } : {}),
    ...(linked ? { goalId: linked } : {}),
    order: all.filter((c) => c.stage === stage).length,
    createdAt: now,
    updatedAt: now,
  });
}

export function patchContent(item: ContentItem, patch: ContentPatch): ContentItem {
  const parsed = contentPatchSchema.parse(patch);
  if (parsed.postedDate !== undefined) {
    if (item.stage !== 'posted') throw new DataError('VALIDATION', 'Only posted cards have a posted date');
    assertNotFutureSource(parsed.postedDate);
  }
  return contentSchema.parse({ ...withoutNulls(item, parsed), updatedAt: nowIso() });
}

/**
 * Moves a card to `stage` at `index` (default: the end) and renumbers both affected columns.
 * Returns every card whose stored record changed.
 */
export function moveContentIn(all: ContentItem[], id: string, stage: ContentStage, options: MoveContentOptions = {}): ContentItem[] {
  const { index, postedDate } = moveContentOptionsSchema.parse(options);
  const item = all.find((c) => c.id === id);
  if (!item) throw new DataError('NOT_FOUND', `Content "${id}" does not exist`);
  if (postedDate !== undefined && stage !== 'posted') throw new DataError('VALIDATION', 'A posted date only applies when moving to Posted');

  const now = nowIso();
  const moved: ContentItem = { ...item, stage, updatedAt: now };
  if (stage === 'posted') {
    const date = postedDate ?? (item.stage === 'posted' ? item.postedDate! : today());
    assertNotFutureSource(date);
    moved.postedDate = date;
  } else {
    delete moved.postedDate;
  }

  const column = (s: ContentStage) => sortContent(all.filter((c) => c.stage === s && c.id !== id));
  const target = column(stage);
  target.splice(Math.min(index ?? target.length, target.length), 0, moved);
  const changed: ContentItem[] = [];
  const renumber = (cards: ContentItem[]) =>
    cards.forEach((c, order) => {
      if (c === moved || c.order !== order) changed.push(contentSchema.parse({ ...c, order }));
    });
  if (item.stage !== stage) renumber(column(item.stage));
  renumber(target);
  return changed;
}

/** The cards left in a column after one is deleted, renumbered (only those that changed). */
export function closeGap(all: ContentItem[], removed: ContentItem): ContentItem[] {
  return sortContent(all.filter((c) => c.stage === removed.stage && c.id !== removed.id)).flatMap((c, order) => (c.order === order ? [] : [{ ...c, order }]));
}

/** Distinct topics, case-insensitive. Per topic the most used spelling wins; ties go to the capitalized one. */
export function contentTopics(all: ContentItem[]): string[] {
  const spellings = new Map<string, Map<string, number>>();
  for (const { topic } of all) {
    if (!topic) continue;
    const forms = spellings.get(topic.toLowerCase()) ?? new Map<string, number>();
    forms.set(topic, (forms.get(topic) ?? 0) + 1);
    spellings.set(topic.toLowerCase(), forms);
  }
  const best = (forms: Map<string, number>) => [...forms].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1))[0]![0];
  return [...spellings.values()].map(best).sort((a, b) => a.localeCompare(b));
}

export function buildInboxItem(text: string): InboxItem {
  return inboxItemSchema.parse({ id: createId('inbox'), text: captureTextSchema.parse(text), createdAt: nowIso() });
}

export const sortInbox = (items: InboxItem[]): InboxItem[] => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

export function patchSettings(settings: AppSettings, patch: SettingsPatch): AppSettings {
  return settingsSchema.parse(withoutNulls(settings, settingsPatchSchema.parse(patch)));
}

/** Card input for a captured thought: short text becomes the title; long text keeps the rest in notes. */
export function contentFromThought(thought: InboxItem, input: Omit<ContentInput, 'title' | 'stage'>): ContentInput {
  const text = thought.text.trim();
  const firstLine = text.split('\n')[0]!.trim();
  const title = firstLine.length <= 120 ? firstLine : `${firstLine.slice(0, 117).trimEnd()}…`;
  const notes = text === title ? undefined : text;
  return { ...(notes && !input.notes ? { notes } : {}), ...input, title, stage: 'idea' };
}
