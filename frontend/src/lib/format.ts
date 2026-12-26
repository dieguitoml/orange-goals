/** Display formatting only. All progress math lives in the backend. */
import { addDays, daysBetween, type Aggregation, parseLocalDate, toLocalDate, today, type ActivityItem, type Goal, type GoalProgress, type LocalDate } from '@backend'

export const YEAR = 2027
export const YEAR_START = `${YEAR}-01-01`
export const YEAR_END = `${YEAR}-12-31`

export const pct = (n: number) => `${Math.round(n)}%`

export function num(n: number) {
  const abs = Math.abs(n)
  const digits = abs >= 100 || Number.isInteger(n) ? 0 : abs >= 10 ? 1 : 2
  return Number(n.toFixed(digits)).toLocaleString(undefined, { maximumFractionDigits: digits })
}

/** "€" and similar symbols go before the number, words after. */
export function withUnit(n: number, unit: string) {
  const u = unit.trim()
  if (/^[€$£¥]$/.test(u)) return `${n < 0 ? '−' : ''}${u}${num(Math.abs(n))}`
  return `${num(n)} ${u}`
}

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const dateYearFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function shortDate(d: LocalDate) {
  const date = parseLocalDate(d)
  return date.getFullYear() === new Date().getFullYear() ? dateFmt.format(date) : dateYearFmt.format(date)
}

export function relativeDay(d: LocalDate, ref: LocalDate = today()) {
  const diff = daysBetween(ref, d)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff > 1 && diff < 7) return `In ${diff} days`
  if (diff < -1 && diff > -7) return `${-diff} days ago`
  return shortDate(d)
}

export function dueLabel(daysUntil: number) {
  if (daysUntil < -1) return `${-daysUntil} days overdue`
  if (daysUntil === -1) return '1 day overdue'
  if (daysUntil === 0) return 'Due today'
  if (daysUntil === 1) return 'Due tomorrow'
  return `In ${daysUntil} days`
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
  if (done) return { label: 'Done', tone: 'good' }
  if (goal.deadline < ref) return { label: 'Overdue', tone: 'danger' }
  switch (progress.pace) {
    case 'ahead':
      return { label: 'Ahead', tone: 'good' }
    case 'onTrack':
      return { label: 'On track', tone: 'neutral' }
    case 'behind':
      return { label: 'Behind', tone: 'warn' }
    case 'notStarted':
      return { label: 'Not started', tone: 'neutral' }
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
  if (progress.remaining <= 0) return 'Target reached'
  if (goal.kind === 'numeric') return `${withUnit(progress.remaining, goal.unit)} to go`
  if (goal.kind === 'habit') {
    const n = Math.round(progress.remaining)
    return `${n} ${goal.frequency.per === 'day' ? 'day' : 'week'}${n === 1 ? '' : 's'} to go`
  }
  return `${progress.remaining} step${progress.remaining === 1 ? '' : 's'} to go`
}

export function currentLabel(goal: Goal, progress: GoalProgress) {
  if (goal.kind === 'numeric') return `${withUnit(progress.current, goal.unit)} of ${withUnit(goal.targetValue, goal.unit)}`
  if (goal.kind === 'habit') {
    // For habits `current` = periods met; the window's period count is current + remaining.
    const total = Math.round(progress.current + progress.remaining)
    return `${progress.current} of ${total} ${goal.frequency.per === 'day' ? 'days' : 'weeks'} met`
  }
  return `${progress.current} of ${goal.milestones.length} steps`
}

export function activityLabel(a: ActivityItem, aggregation?: Aggregation): string {
  if (a.type === 'milestone') return `✓ ${a.title}`
  if (a.type === 'checkIn') return `✓ ${a.goalTitle}`
  if (aggregation === 'latest') return `${withUnit(a.value, a.unit)} now`
  const sign = a.value > 0 ? '+' : ''
  return `${sign}${withUnit(a.value, a.unit)}`
}

/** Date of an activity, for grouping: the entry's date or the local day of a milestone tick. */
export function activityDate(a: ActivityItem): LocalDate {
  if (a.type === 'progress' || a.type === 'checkIn') return a.date
  return toLocalDate(new Date(a.at))
}

export function formatBytes(n: number | null) {
  if (n == null) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`
}
