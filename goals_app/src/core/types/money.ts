import type { IsoTimestamp, LocalDate } from './domain';

export const MOVEMENT_TYPES = ['expense', 'income'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** Ids only: names and emoji belong to the screens. Add freely; never rename or remove one that is in use. */
export const MOVEMENT_CATEGORIES = {
  expense: ['home', 'groceries', 'eatingOut', 'transport', 'health', 'sport', 'shopping', 'leisure', 'travel', 'subscriptions', 'content', 'gifts', 'other'],
  income: ['salary', 'collabs', 'sales', 'refund', 'gifts', 'other'],
} as const satisfies Record<MovementType, readonly string[]>;

/** Money that came in or went out. Shared like the content board. */
export interface Movement {
  id: string;
  type: MovementType;
  /** Whole cents, always positive: `type` says the direction. */
  amount: number;
  /** One of MOVEMENT_CATEGORIES[type]; possibly another one, if a newer version of the app wrote it. */
  category: string;
  date: LocalDate;
  note?: string;
  /** Who paid or received it: a name. */
  author?: string;
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface MovementInput {
  type: MovementType;
  amount: number;
  category: string;
  /** Default: today. */
  date?: LocalDate;
  note?: string;
  /** Default: `settings.me`. `null` = nobody. */
  author?: string | null;
}

/** `null` clears a field. */
export interface MovementPatch {
  type?: MovementType;
  amount?: number;
  category?: string;
  date?: LocalDate;
  note?: string | null;
  author?: string | null;
}

export interface MoneySummary {
  /** All in cents. */
  income: number;
  expense: number;
  /** income − expense. */
  balance: number;
  /** Expenses per category, biggest first. */
  byCategory: { category: string; amount: number }[];
}
