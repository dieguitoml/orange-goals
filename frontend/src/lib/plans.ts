/** Display helpers for calendar plans. Occurrences, ticks and links are computed by the backend. */
import { PLAN_TYPES, addDays, dayOfWeek, parseLocalDate, type LocalDate, type Plan, type PlanType } from '@backend'

export { PLAN_TYPES }

export const PLAN_META: Record<PlanType, { label: string; emoji: string; tint: string }> = {
  gym: { label: 'Gym', emoji: '💪', tint: '#4F9D8A' },
  date: { label: 'Date', emoji: '💛', tint: '#E07A9A' },
  plan: { label: 'Plan', emoji: '📌', tint: '#8E6BBF' },
  content: { label: 'Content', emoji: '🎥', tint: '#E0A526' },
  other: { label: 'Other', emoji: '✨', tint: '#8F8C84' },
}

/** Weekday chips, Monday first (values are 0 = Sunday … 6 = Saturday, as in the backend). */
export const WEEKDAY_CHIPS = [
  { value: 1, short: 'M', label: 'Monday' },
  { value: 2, short: 'T', label: 'Tuesday' },
  { value: 3, short: 'W', label: 'Wednesday' },
  { value: 4, short: 'T', label: 'Thursday' },
  { value: 5, short: 'F', label: 'Friday' },
  { value: 6, short: 'S', label: 'Saturday' },
  { value: 0, short: 'S', label: 'Sunday' },
]

const shortWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
/** "Mon/Wed/Fri" */
export function repeatLabel(plan: Plan) {
  if (!plan.repeat) return null
  const days = WEEKDAY_CHIPS.filter((c) => plan.repeat!.weekdays.includes(c.value))
  if (days.length === 7) return 'Every day'
  // 2027-01-31 is a Sunday: adding the weekday number gives a date with that weekday's name.
  return days.map((c) => shortWeekday.format(parseLocalDate(addDays('2027-01-31', c.value)))).join('/')
}

/** "07:00–08:15", "13:00" or "" for untimed plans. */
export const timeRange = (p: Pick<Plan, 'time' | 'endTime'>) => (p.time ? (p.endTime ? `${p.time}–${p.endTime}` : p.time) : '')

/** Monday-first week start. */
export const weekStart = (d: LocalDate) => addDays(d, -((dayOfWeek(d) + 6) % 7))
