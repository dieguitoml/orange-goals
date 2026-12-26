/** Display helpers for the content board. The rules (posting, +1, ordering) live in the backend. */
import { CONTENT_FORMATS, CONTENT_STAGES, daysBetween, today, type ContentFormat, type ContentStage, type Goal, type LocalDate } from '@backend'
import { shortDate } from './format'

export { CONTENT_FORMATS, CONTENT_STAGES }

export const STAGE_META: Record<ContentStage, { label: string; short: string; emoji: string; tint: string }> = {
  idea: { label: 'Ideas', short: 'Ideas', emoji: '💡', tint: '#E0A526' },
  toRecord: { label: 'To record', short: 'Record', emoji: '🎬', tint: '#D9576C' },
  toEdit: { label: 'To edit', short: 'Edit', emoji: '✂️', tint: '#8E6BBF' },
  ready: { label: 'Ready', short: 'Ready', emoji: '✅', tint: '#4F7CAC' },
  posted: { label: 'Posted', short: 'Posted', emoji: '📸', tint: '#4C9F70' },
}

/** Label for the one-tap button that moves a card along. */
export const NEXT_LABEL: Record<Exclude<ContentStage, 'posted'>, string> = {
  idea: 'To record',
  toRecord: 'To edit',
  toEdit: 'Ready',
  ready: 'Posted',
}

export function nextStage(stage: ContentStage): ContentStage | null {
  const i = CONTENT_STAGES.indexOf(stage)
  return i >= 0 && i < CONTENT_STAGES.length - 1 ? CONTENT_STAGES[i + 1]! : null
}

export const FORMAT_LABEL: Record<ContentFormat, string> = {
  reel: 'Reel',
  carousel: 'Carousel',
  story: 'Story',
  post: 'Post',
}

/** Shown as topic chips when no card has a topic yet. */
export const SEED_TOPICS = ['Fitness', 'Food', 'Lifestyle']

/** Goals a card, plan or book (or a default setting) may count toward: numeric goals that add up, and habits. */
export const isLinkableGoal = (g: Goal) => (g.kind === 'numeric' && g.aggregation === 'sum') || g.kind === 'habit'

/** "Posted today" / "Posted yesterday" / "Posted 12 Oct". */
export function postedLabel(d: LocalDate, ref: LocalDate = today()) {
  const diff = daysBetween(ref, d)
  if (diff === 0) return 'Posted today'
  if (diff === -1) return 'Posted yesterday'
  return `Posted ${shortDate(d)}`
}
