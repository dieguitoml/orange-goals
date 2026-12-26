import { z } from 'zod';
import { BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, CONTENT_FORMATS, CONTENT_STAGES, MANDALA_SIZE } from '../types';
import { isValidLocalDate } from '../utils/dates';

/** Zod schemas mirroring the exported interfaces. Used at every trust boundary. */

export const localDateSchema = z.string().refine(isValidLocalDate, 'Expected a valid YYYY-MM-DD date');
export const isoTimestampSchema = z.iso.datetime();
const idSchema = z.string().min(1);
const titleSchema = z.string().trim().min(1, 'Required').max(200);
const whySchema = z.string().trim().max(2000);
const noteSchema = z.string().trim().max(1000);
const unitSchema = z.string().trim().min(1, 'Required').max(20);
const orderSchema = z.number().int().nonnegative();
const statusSchema = z.enum(['active', 'done', 'archived']);
const aggregationSchema = z.enum(['sum', 'latest']);

// ---- Stored records ----

export const areaSchema = z.object({
  id: idSchema,
  name: titleSchema,
  emoji: z.string().trim().min(1, 'Required').max(32),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Expected a #RRGGBB color'),
  order: orderSchema,
});

export const milestoneSchema = z.object({
  id: idSchema,
  title: titleSchema,
  dueDate: localDateSchema.optional(),
  doneAt: isoTimestampSchema.optional(),
  order: orderSchema,
});

export const frequencySchema = z.discriminatedUnion('per', [
  z.strictObject({ per: z.literal('day') }),
  z.strictObject({ per: z.literal('week'), times: z.number().int().min(1).max(7) }),
]);

const goalBase = {
  id: idSchema,
  areaId: idSchema,
  title: titleSchema,
  why: whySchema.optional(),
  startDate: localDateSchema,
  deadline: localDateSchema,
  status: statusSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
};

export const goalSchema = z
  .discriminatedUnion('kind', [
    z.object({
      ...goalBase,
      kind: z.literal('numeric'),
      unit: unitSchema,
      startValue: z.number(),
      targetValue: z.number(),
      aggregation: aggregationSchema,
    }),
    z.object({ ...goalBase, kind: z.literal('milestone'), milestones: z.array(milestoneSchema) }),
    z.object({ ...goalBase, kind: z.literal('habit'), frequency: frequencySchema }),
  ])
  .superRefine((g, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (g.deadline < g.startDate) issue('deadline', 'Must not be before the start date');
    if (g.kind === 'numeric') {
      if (g.targetValue === g.startValue) issue('targetValue', 'Must differ from the start value');
      else if (g.aggregation === 'sum' && g.targetValue < g.startValue) issue('targetValue', 'Must be above the start value when progress is summed');
    } else if (g.kind === 'milestone' && new Set(g.milestones.map((m) => m.id)).size !== g.milestones.length) {
      issue('milestones', 'Duplicate milestone id');
    }
  });

export const entrySchema = z.object({
  id: idSchema,
  goalId: idSchema,
  date: localDateSchema,
  value: z.number(),
  note: noteSchema.optional(),
  loggedAt: isoTimestampSchema,
  source: z.object({ type: z.enum(['content', 'plan', 'book']), id: idSchema, date: localDateSchema.optional() }).optional(),
});

const longTextSchema = z.string().trim().max(5000);
const topicSchema = z.string().trim().min(1).max(40);
export const contentStageSchema = z.enum(CONTENT_STAGES);
export const contentFormatSchema = z.enum(CONTENT_FORMATS);
export const contentSchema = z
  .object({
    id: idSchema,
    title: titleSchema,
    format: contentFormatSchema,
    topic: topicSchema.optional(),
    stage: contentStageSchema,
    hook: longTextSchema.optional(),
    script: longTextSchema.optional(),
    shotList: longTextSchema.optional(),
    notes: longTextSchema.optional(),
    goalId: idSchema.optional(),
    postedDate: localDateSchema.optional(),
    order: orderSchema,
    createdAt: isoTimestampSchema,
    updatedAt: isoTimestampSchema,
  })
  .superRefine((c, ctx) => {
    if ((c.stage === 'posted') !== (c.postedDate !== undefined)) {
      ctx.addIssue({ code: 'custom', path: ['postedDate'], message: 'Set exactly when the card is posted' });
    }
  });
export const inboxItemSchema = z.object({ id: idSchema, text: z.string().trim().min(1, 'Required').max(1000), createdAt: isoTimestampSchema });
export const settingsSchema = z.object({ contentGoalId: idSchema.optional() });

// ---- Inputs (strict: a misspelled field is an error, not silently ignored) ----

export const areaInputSchema = z.strictObject({ ...areaSchema.omit({ id: true }).shape, order: orderSchema.optional() });
export const areaPatchSchema = areaInputSchema.partial();

export const milestoneInputSchema = z.strictObject({ title: titleSchema, dueDate: localDateSchema.optional() });
export const milestonePatchSchema = z.strictObject({ title: titleSchema.optional(), dueDate: localDateSchema.nullable().optional() });

const goalInputBase = {
  areaId: idSchema,
  title: titleSchema,
  why: whySchema.optional(),
  startDate: localDateSchema.optional(),
  deadline: localDateSchema.optional(),
};

export const goalInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...goalInputBase,
    kind: z.literal('numeric'),
    unit: unitSchema,
    startValue: z.number().default(0),
    targetValue: z.number(),
    aggregation: aggregationSchema,
  }),
  z.strictObject({ ...goalInputBase, kind: z.literal('milestone'), milestones: z.array(milestoneInputSchema).default([]) }),
  z.strictObject({ ...goalInputBase, kind: z.literal('habit'), frequency: frequencySchema }),
]);

const goalPatchBase = {
  areaId: idSchema.optional(),
  title: titleSchema.optional(),
  why: whySchema.nullable().optional(),
  startDate: localDateSchema.optional(),
  deadline: localDateSchema.optional(),
  status: statusSchema.optional(),
};

export const goalPatchSchemas = {
  numeric: z.strictObject({
    ...goalPatchBase,
    unit: unitSchema.optional(),
    startValue: z.number().optional(),
    targetValue: z.number().optional(),
    aggregation: aggregationSchema.optional(),
  }),
  milestone: z.strictObject(goalPatchBase),
  habit: z.strictObject({ ...goalPatchBase, frequency: frequencySchema.optional() }),
};

export const entryInputSchema = z.strictObject({ date: localDateSchema.optional(), value: z.number(), note: noteSchema.optional() });
export const entryPatchSchema = z.strictObject({
  date: localDateSchema.optional(),
  value: z.number().optional(),
  note: noteSchema.nullable().optional(),
});
export const contentInputSchema = z.strictObject({
  title: titleSchema,
  format: contentFormatSchema.optional(),
  topic: topicSchema.optional(),
  stage: z.enum(['idea', 'toRecord', 'toEdit', 'ready']).optional(),
  hook: longTextSchema.optional(),
  script: longTextSchema.optional(),
  shotList: longTextSchema.optional(),
  notes: longTextSchema.optional(),
  goalId: idSchema.nullable().optional(),
});
export const contentPatchSchema = z.strictObject({
  title: titleSchema.optional(),
  format: contentFormatSchema.optional(),
  topic: topicSchema.nullable().optional(),
  hook: longTextSchema.nullable().optional(),
  script: longTextSchema.nullable().optional(),
  shotList: longTextSchema.nullable().optional(),
  notes: longTextSchema.nullable().optional(),
  goalId: idSchema.nullable().optional(),
  postedDate: localDateSchema.optional(),
});
export const moveContentOptionsSchema = z.strictObject({ index: z.number().int().nonnegative().optional(), postedDate: localDateSchema.optional() });
export const contentFilterSchema = z.strictObject({ stage: contentStageSchema.optional() });
export const captureTextSchema = z.string().trim().min(1, 'Required').max(1000);
export const settingsPatchSchema = z.strictObject({ contentGoalId: idSchema.nullable().optional() });
export const entryRangeSchema = z.strictObject({ from: localDateSchema.optional(), to: localDateSchema.optional() });
export const importModeSchema = z.enum(['replace', 'merge']);

// ---- Mandala chart (texts may be empty: the chart is filled in little by little) ----

const cellSchema = z.string().trim().max(120);
const eightOf = <T extends z.ZodType>(item: T) => z.array(item).length(MANDALA_SIZE);
const mandalaActionSchema = z
  .object({ title: cellSchema, done: z.boolean() })
  .transform(({ title, done }) => ({ title, done: done && title !== '' }));

export const mandalaSchema = z.object({
  goal: cellSchema,
  pillars: eightOf(z.object({ title: cellSchema, actions: eightOf(mandalaActionSchema) })),
  updatedAt: isoTimestampSchema,
});
export const mandalaPatchSchema = z.strictObject({ goal: cellSchema.optional(), pillarTitles: eightOf(cellSchema).optional() });
export const mandalaPillarPatchSchema = z.strictObject({ title: cellSchema.optional(), actions: eightOf(mandalaActionSchema).optional() });
export const mandalaPillarIndexSchema = z.number().int().min(0).max(MANDALA_SIZE - 1);

// ---- Backup ----

export const backupFileSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
    exportedAt: isoTimestampSchema,
    appVersion: z.string(),
    data: z.object({
      areas: z.array(areaSchema),
      goals: z.array(goalSchema),
      entries: z.array(entrySchema),
      mandala: mandalaSchema.optional(),
      content: z.array(contentSchema).optional(),
      inbox: z.array(inboxItemSchema).optional(),
      settings: settingsSchema.optional(),
    }),
  })
  .superRefine(({ data }, ctx) => {
    const issue = (table: string, i: number, message: string) => ctx.addIssue({ code: 'custom', path: ['data', table, i], message });
    for (const table of ['areas', 'goals', 'entries', 'content', 'inbox'] as const) {
      const seen = new Set<string>();
      (data[table] ?? []).forEach(({ id }, i) => (seen.has(id) ? issue(table, i, `Duplicate id "${id}"`) : seen.add(id)));
    }
    const areaIds = new Set(data.areas.map((a) => a.id));
    const kinds = new Map(data.goals.map((g) => [g.id, g.kind]));
    data.goals.forEach((g, i) => areaIds.has(g.areaId) || issue('goals', i, `Unknown area "${g.areaId}"`));
    data.entries.forEach((e, i) => ['numeric', 'habit'].includes(kinds.get(e.goalId) ?? '') || issue('entries', i, `No numeric or habit goal "${e.goalId}"`));
    const checkIns = new Set<string>();
    data.entries.forEach((e, i) => {
      if (kinds.get(e.goalId) !== 'habit') return;
      const key = `${e.goalId}|${e.date}`;
      if (checkIns.has(key)) issue('entries', i, `Two check-ins on ${e.date} for "${e.goalId}"`);
      checkIns.add(key);
    });
  });
