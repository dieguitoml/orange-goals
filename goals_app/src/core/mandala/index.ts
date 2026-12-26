import { MANDALA_SIZE, type Mandala, type MandalaPatch, type MandalaPillarPatch } from '../types';
import { nowIso } from '../utils/dates';
import { mandalaPatchSchema, mandalaPillarIndexSchema, mandalaPillarPatchSchema, mandalaSchema } from '../validation';

export function emptyMandala(): Mandala {
  const eight = <T>(make: () => T): T[] => Array.from({ length: MANDALA_SIZE }, make);
  return { goal: '', pillars: eight(() => ({ title: '', actions: eight(() => ({ title: '', done: false })) })), updatedAt: nowIso() };
}

/** `current` is null before the first edit. */
export function patchMandala(current: Mandala | null, patch: MandalaPatch): Mandala {
  const { goal, pillarTitles } = mandalaPatchSchema.parse(patch);
  const chart = current ?? emptyMandala();
  return mandalaSchema.parse({
    goal: goal ?? chart.goal,
    pillars: chart.pillars.map((p, i) => ({ ...p, title: pillarTitles?.[i] ?? p.title })),
    updatedAt: nowIso(),
  });
}

export function patchMandalaPillar(current: Mandala | null, index: number, patch: MandalaPillarPatch): Mandala {
  const target = mandalaPillarIndexSchema.parse(index);
  const { title, actions } = mandalaPillarPatchSchema.parse(patch);
  const chart = current ?? emptyMandala();
  return mandalaSchema.parse({
    ...chart,
    pillars: chart.pillars.map((p, i) => (i === target ? { title: title ?? p.title, actions: actions ?? p.actions } : p)),
    updatedAt: nowIso(),
  });
}
