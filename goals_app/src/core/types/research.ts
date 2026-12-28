import type { IsoTimestamp } from './domain';

/** Research about content, e.g. an answer from Claude. Shared like the content board. */
export interface Research {
  id: string;
  title: string;
  /** Markdown. */
  body?: string;
  /** Where it came from (http or https). */
  link?: string;
  /** Who added it: a name. */
  author?: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface ResearchInput {
  title: string;
  body?: string;
  link?: string;
  /** Default: `settings.me`. `null` = nobody. */
  author?: string | null;
}

/** `null` clears a field. */
export interface ResearchPatch {
  title?: string;
  body?: string | null;
  link?: string | null;
  author?: string | null;
}
