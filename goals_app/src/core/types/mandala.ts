import type { IsoTimestamp } from './domain';

/** A mandala chart has 8 focus areas around the main goal, and 8 actions around each of them. */
export const MANDALA_SIZE = 8;

export interface MandalaAction {
  /** '' while the cell is empty. */
  title: string;
  /** Always false for an empty cell. */
  done: boolean;
}

export interface MandalaPillar {
  title: string;
  /** Always 8, in reading order around the center. */
  actions: MandalaAction[];
}

/** The 9×9 chart. Independent of areas and goals: it does not count towards their progress. */
export interface Mandala {
  goal: string;
  /** Always 8, in reading order around the center. */
  pillars: MandalaPillar[];
  updatedAt: IsoTimestamp;
}

export interface MandalaPatch {
  goal?: string;
  /** All 8 titles; '' empties one. Actions are kept. */
  pillarTitles?: string[];
}

export interface MandalaPillarPatch {
  title?: string;
  /** All 8 actions. */
  actions?: MandalaAction[];
}
