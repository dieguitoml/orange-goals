/** Pure rules for the shared research notes. */
import type { AppSettings, Research, ResearchInput, ResearchPatch } from '../types';
import { nowIso } from '../utils/dates';
import { createId } from '../utils/ids';
import { researchInputSchema, researchPatchSchema, researchSchema } from '../validation';

export function buildResearch(input: ResearchInput, settings: AppSettings): Research {
  const { author = settings.me, ...rest } = researchInputSchema.parse(input);
  const now = nowIso();
  return researchSchema.parse({ ...rest, ...(author ? { author } : {}), id: createId('research'), createdAt: now, updatedAt: now });
}

export function patchResearch(item: Research, patch: ResearchPatch): Research {
  const changes = Object.entries(researchPatchSchema.parse(patch)).filter(([, v]) => v !== undefined);
  const next = Object.entries({ ...item, ...Object.fromEntries(changes), updatedAt: nowIso() }).filter(([, v]) => v !== null);
  return researchSchema.parse(Object.fromEntries(next));
}

/** Newest first. */
export const sortResearch = (items: readonly Research[]): Research[] => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
