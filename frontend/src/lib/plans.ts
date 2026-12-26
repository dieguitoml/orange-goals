/** Display helpers for calendar plans. Occurrences, ticks and links are computed by the backend. */
import { PLAN_TYPES, addDays, dayOfWeek, parseLocalDate, type LocalDate, type Plan, type PlanType } from '@backend'

export { PLAN_TYPES }

export const PLAN_META: Record<PlanType, { label: string; emoji: string; tint: string }> = {
  gym: { label: 'Gimnasio', emoji: '💪', tint: '#D9779B' },
  date: { label: 'Cita', emoji: '💗', tint: '#E0607E' },
  plan: { label: 'Plan', emoji: '📌', tint: '#A57BC8' },
  content: { label: 'Contenido', emoji: '🎥', tint: '#E8946A' },
  other: { label: 'Otro', emoji: '✨', tint: '#B795A6' },
}

/** Weekday chips, Monday first (values are 0 = Sunday … 6 = Saturday, as in the backend). */
export const WEEKDAY_CHIPS = [
  { value: 1, short: 'L', label: 'lunes' },
  { value: 2, short: 'M', label: 'martes' },
  { value: 3, short: 'X', label: 'miércoles' },
  { value: 4, short: 'J', label: 'jueves' },
  { value: 5, short: 'V', label: 'viernes' },
  { value: 6, short: 'S', label: 'sábado' },
  { value: 0, short: 'D', label: 'domingo' },
]

const shortWeekday = new Intl.DateTimeFormat('es-ES', { weekday: 'short' })
/** "lun/mié/vie" */
export function repeatLabel(plan: Plan) {
  if (!plan.repeat) return null
  const days = WEEKDAY_CHIPS.filter((c) => plan.repeat!.weekdays.includes(c.value))
  if (days.length === 7) return 'Cada día'
  // 2027-01-31 is a Sunday: adding the weekday number gives a date with that weekday's name.
  return days.map((c) => shortWeekday.format(parseLocalDate(addDays('2027-01-31', c.value)))).join('/')
}

/** "07:00–08:15", "13:00" or "" for untimed plans. */
export const timeRange = (p: Pick<Plan, 'time' | 'endTime'>) => (p.time ? (p.endTime ? `${p.time}–${p.endTime}` : p.time) : '')

/** Monday-first week start. */
export const weekStart = (d: LocalDate) => addDays(d, -((dayOfWeek(d) + 6) % 7))
