import type { Area } from '../types';

export const APP_VERSION = '1.0.0';
export const DEFAULT_DB_NAME = 'goals_app';
export const DEFAULT_DEADLINE = '2027-12-31';
export const UPCOMING_MILESTONE_DAYS = 30;
export const RECENT_ACTIVITY_LIMIT = 10;

/** Created on first start. Fixed ids, so backups from different devices line up. */
export const SEED_AREAS: readonly Area[] = [
  { id: 'area_health', name: 'Salud', emoji: '🌸', color: '#E5739A', order: 0 },
  { id: 'area_career', name: 'Marca personal', emoji: '✨', color: '#B58BD6', order: 1 },
  { id: 'area_money', name: 'Dinero', emoji: '💸', color: '#E6A86C', order: 2 },
  { id: 'area_learning', name: 'Aprender', emoji: '📖', color: '#8FA8DC', order: 3 },
  { id: 'area_relationships', name: 'Amor y amigas', emoji: '💗', color: '#D9576C', order: 4 },
  { id: 'area_fun', name: 'Disfrutar', emoji: '🎀', color: '#F2A0B8', order: 5 },
];

/** The English names areas were first seeded with; renamed to Spanish on start if never edited. */
export const LEGACY_AREA_NAMES: Readonly<Record<string, string>> = {
  area_health: 'Health',
  area_career: 'Career',
  area_money: 'Money',
  area_learning: 'Learning',
  area_relationships: 'Relationships',
  area_fun: 'Fun',
};
