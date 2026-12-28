/** Display helpers for the content board. The rules (posting, +1, ordering) live in the backend. */
import { CONTENT_FORMATS, CONTENT_STAGES, daysBetween, today, type BoardStage, type ContentFormat, type ContentStage, type Goal, type LocalDate } from '@backend'
import { shortDate } from './format'

export { CONTENT_FORMATS, CONTENT_STAGES }

export const STAGE_META: Record<ContentStage, { label: string; short: string; emoji: string; tint: string }> = {
  idea: { label: 'Idea', short: 'Idea', emoji: '💡', tint: '#E8A23A' },
  toRecord: { label: 'Por grabar', short: 'Grabar', emoji: '🎬', tint: '#D9577E' },
  toEdit: { label: 'Por editar', short: 'Editar', emoji: '✂️', tint: '#A57BC8' },
  ready: { label: 'Lista', short: 'Lista', emoji: '🎀', tint: '#E07AA6' },
  posted: { label: 'Publicado', short: 'Publicado', emoji: '📸', tint: '#5E9F7A' },
  discarded: { label: 'Descartadas', short: 'Descartadas', emoji: '🗂️', tint: '#9A8590' },
}

/** Label for the one-tap button that moves a card along. */
export const NEXT_LABEL: Record<Exclude<BoardStage, 'posted'>, string> = {
  idea: 'Por grabar',
  toRecord: 'Por editar',
  toEdit: 'Lista',
  ready: 'Publicado',
}

export function nextStage(stage: ContentStage): ContentStage | null {
  const i = (CONTENT_STAGES as readonly ContentStage[]).indexOf(stage)
  return i >= 0 && i < CONTENT_STAGES.length - 1 ? CONTENT_STAGES[i + 1]! : null
}

export const FORMAT_LABEL: Record<ContentFormat, string> = {
  reel: 'Reel',
  carousel: 'Carrusel',
  story: 'Historia',
  post: 'Publicación',
}

/** Shown as topic chips when no card has a topic yet. */
export const SEED_TOPICS = ['Fitness', 'Recetas', 'Día a día']

/** Goals a card, plan or book (or a default setting) may count toward: numeric goals that add up, and habits. */
export const isLinkableGoal = (g: Goal) => (g.kind === 'numeric' && g.aggregation === 'sum') || g.kind === 'habit'

/** "Publicado hoy" / "Publicado ayer" / "Publicado el 12 oct". */
export function postedLabel(d: LocalDate, ref: LocalDate = today()) {
  const diff = daysBetween(ref, d)
  if (diff === 0) return 'Publicado hoy'
  if (diff === -1) return 'Publicado ayer'
  return `Publicado el ${shortDate(d)}`
}
