/** Display formatting only. All progress math lives in the backend. */
import { addDays, daysBetween, type Aggregation, parseLocalDate, toLocalDate, today, type ActivityItem, type Goal, type GoalProgress, type LocalDate } from '@backend'

export const YEAR = 2027
export const YEAR_START = `${YEAR}-01-01`
export const YEAR_END = `${YEAR}-12-31`

export const pct = (n: number) => `${Math.round(n)} %`

export function num(n: number) {
  const abs = Math.abs(n)
  const digits = abs >= 100 || Number.isInteger(n) ? 0 : abs >= 10 ? 1 : 2
  return Number(n.toFixed(digits)).toLocaleString('es-ES', { maximumFractionDigits: digits })
}

/** "€" and similar symbols go before the number, words after. */
export function withUnit(n: number, unit: string) {
  const u = unit.trim()
  // Spanish style: "1.200 €", symbol after the number.
  if (/^[€$£¥]$/.test(u)) return `${n < 0 ? '−' : ''}${num(Math.abs(n))} ${u}`
  return `${num(n)} ${u}`
}

const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const dateYearFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

export function shortDate(d: LocalDate) {
  const date = parseLocalDate(d)
  return date.getFullYear() === new Date().getFullYear() ? dateFmt.format(date) : dateYearFmt.format(date)
}

export function relativeDay(d: LocalDate, ref: LocalDate = today()) {
  const diff = daysBetween(ref, d)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  if (diff === -1) return 'Ayer'
  if (diff > 1 && diff < 7) return `En ${diff} días`
  if (diff < -1 && diff > -7) return `Hace ${-diff} días`
  return shortDate(d)
}

export function dueLabel(daysUntil: number) {
  if (daysUntil < -1) return `Venció hace ${-daysUntil} días`
  if (daysUntil === -1) return 'Venció ayer'
  if (daysUntil === 0) return 'Vence hoy'
  if (daysUntil === 1) return 'Vence mañana'
  return `En ${daysUntil} días`
}

/** How far through 2027 `date` is, 0–100 (the backend dashboard no longer carries it). */
export function yearPercent(date: LocalDate = today()) {
  const total = daysBetween(YEAR_START, YEAR_END) + 1
  const done = daysBetween(YEAR_START, addDays(date, 1))
  return Math.min(100, Math.max(0, (done / total) * 100))
}

export type PaceTone = 'good' | 'neutral' | 'warn' | 'danger'
export interface PaceMeta {
  label: string
  tone: PaceTone
}

/**
 * The backend's pace has no "overdue"; we show it when the deadline has passed and the goal isn't done.
 */
export function paceMeta(goal: Goal, progress: GoalProgress, ref: LocalDate = today()): PaceMeta {
  const done = progress.pace === 'done' || goal.status === 'done'
  if (done) return { label: 'Hecho', tone: 'good' }
  if (goal.deadline < ref) return { label: 'Fuera de plazo', tone: 'danger' }
  switch (progress.pace) {
    case 'ahead':
      return { label: 'Vas adelantada', tone: 'good' }
    case 'onTrack':
      return { label: 'Vas bien', tone: 'neutral' }
    case 'behind':
      return { label: 'Vas atrasada', tone: 'warn' }
    case 'notStarted':
      return { label: 'Sin empezar', tone: 'neutral' }
    default:
      return { label: String(progress.pace), tone: 'neutral' }
  }
}

export const TONE_CLASS: Record<PaceTone, string> = {
  good: 'bg-good-soft text-good',
  neutral: 'bg-neutral-soft text-muted',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
}

export function remainingLabel(goal: Goal, progress: GoalProgress) {
  if (progress.remaining <= 0) return '¡Objetivo cumplido!'
  if (goal.kind === 'numeric') return `Faltan ${withUnit(progress.remaining, goal.unit)}`
  if (goal.kind === 'habit') {
    const n = Math.round(progress.remaining)
    return `${n === 1 ? 'Falta' : 'Faltan'} ${n} ${goal.frequency.per === 'day' ? 'día' : 'semana'}${n === 1 ? '' : 's'}`
  }
  return `${progress.remaining === 1 ? 'Falta 1 paso' : `Faltan ${progress.remaining} pasos`}`
}

export function currentLabel(goal: Goal, progress: GoalProgress) {
  if (goal.kind === 'numeric') return `${withUnit(progress.current, goal.unit)} de ${withUnit(goal.targetValue, goal.unit)}`
  if (goal.kind === 'habit') {
    // For habits `current` = periods met; the window's period count is current + remaining.
    const total = Math.round(progress.current + progress.remaining)
    return `${progress.current} de ${total} ${goal.frequency.per === 'day' ? 'días cumplidos' : 'semanas cumplidas'}`
  }
  return `${progress.current} de ${goal.milestones.length} pasos`
}

export function activityLabel(a: ActivityItem, aggregation?: Aggregation): string {
  if (a.type === 'milestone') return `✓ ${a.title}`
  if (a.type === 'checkIn') return `✓ ${a.goalTitle}`
  if (aggregation === 'latest') return `ahora ${withUnit(a.value, a.unit)}`
  const sign = a.value > 0 ? '+' : ''
  return `${sign}${withUnit(a.value, a.unit)}`
}

/** Date of an activity, for grouping: the entry's date or the local day of a milestone tick. */
export function activityDate(a: ActivityItem): LocalDate {
  if (a.type === 'progress' || a.type === 'checkIn') return a.date
  return toLocalDate(new Date(a.at))
}

const dec = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatBytes(n: number | null) {
  if (n == null) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${dec(n / 1024)} KB`
  if (n < 1024 * 1024 * 1024) return `${dec(n / 1024 / 1024)} MB`
  return `${dec(n / 1024 / 1024 / 1024)} GB`
}
