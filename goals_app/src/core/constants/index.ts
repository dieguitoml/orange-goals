import type { Area } from '../types';

export const APP_VERSION = '1.0.0';
export const DEFAULT_DB_NAME = 'goals_app';
export const DEFAULT_DEADLINE = '2027-12-31';
export const UPCOMING_MILESTONE_DAYS = 30;
export const RECENT_ACTIVITY_LIMIT = 10;

/** Created on first start. Fixed ids, so backups from different devices line up. */
export const SEED_AREAS: readonly Area[] = [
  { id: 'area_health', name: 'Health', emoji: '💪', color: '#F07F2E', order: 0 },
  { id: 'area_career', name: 'Career', emoji: '💼', color: '#4F7CAC', order: 1 },
  { id: 'area_money', name: 'Money', emoji: '💰', color: '#4C9F70', order: 2 },
  { id: 'area_learning', name: 'Learning', emoji: '📚', color: '#8E6BBF', order: 3 },
  { id: 'area_relationships', name: 'Relationships', emoji: '❤️', color: '#D9576C', order: 4 },
  { id: 'area_fun', name: 'Fun', emoji: '🎉', color: '#E0A526', order: 5 },
];
