import type { IsoTimestamp, LocalDate } from './domain';

export const CONTENT_STAGES = ['idea', 'toRecord', 'toEdit', 'ready', 'posted'] as const;
export type BoardStage = (typeof CONTENT_STAGES)[number];
/** The board's columns, plus the ideas set aside, which are kept off the board. */
export const ALL_CONTENT_STAGES = [...CONTENT_STAGES, 'discarded'] as const;
export type ContentStage = (typeof ALL_CONTENT_STAGES)[number];
export const CONTENT_FORMATS = ['reel', 'carousel', 'story', 'post'] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

/** A card on the content board (Idea → To record → To edit → Ready → Posted). */
export interface ContentItem {
  id: string;
  title: string;
  format: ContentFormat;
  /** Free text, e.g. "Fitness". See `listContentTopics()`. */
  topic?: string;
  stage: ContentStage;
  hook?: string;
  script?: string;
  shotList?: string;
  notes?: string;
  /** Whose idea it is: a name. */
  author?: string;
  /** Goal that gets +1 when the card is posted (numeric goal summed as it goes). */
  goalId?: string;
  /** Set while the card is in `posted`. */
  postedDate?: LocalDate;
  /** Position within its stage, 0..n-1. */
  order: number;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface ContentInput {
  title: string;
  format?: ContentFormat;
  topic?: string;
  /** Default `idea`. Creating straight into `posted` is not allowed: use `moveContent`. */
  stage?: Exclude<BoardStage, 'posted'>;
  hook?: string;
  script?: string;
  shotList?: string;
  notes?: string;
  /** Default: `settings.me`. `null` = nobody. */
  author?: string | null;
  /** Default: `settings.contentGoalId`. `null` = no goal even if a default is set. */
  goalId?: string | null;
}

/** `null` clears a field. Stage and order change only through `moveContent`. */
export interface ContentPatch {
  title?: string;
  format?: ContentFormat;
  topic?: string | null;
  hook?: string | null;
  script?: string | null;
  shotList?: string | null;
  notes?: string | null;
  author?: string | null;
  goalId?: string | null;
  /** Only for posted cards: corrects the date (and moves the +1 with it). */
  postedDate?: LocalDate;
}

export interface MoveContentOptions {
  /** Position in the target stage (default: the end). */
  index?: number;
  /** When moving into `posted`. Default today; never in the future. */
  postedDate?: LocalDate;
}

export interface ContentFilter {
  stage?: ContentStage;
}

/** A quick thought captured to sort later. */
export interface InboxItem {
  id: string;
  text: string;
  createdAt: IsoTimestamp;
}

export interface AppSettings {
  /** Default goal for new content cards. */
  contentGoalId?: string;
  /** Default goal for new books. */
  readingGoalId?: string;
  /** Name of the person using this device: the author of new content cards. */
  me?: string;
}

export interface SettingsPatch {
  contentGoalId?: string | null;
  readingGoalId?: string | null;
  me?: string | null;
}
