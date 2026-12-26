/** Display helpers for habit goals. Streaks, adherence and periods come from the backend. */
import { addDays, dayOfWeek, type HabitFrequency, type HabitGoal, type LocalDate } from '@backend'

export const frequencyLabel = (f: HabitFrequency) =>
  f.per === 'day' ? 'Cada día' : `${f.times} ${f.times === 1 ? 'vez' : 'veces'} por semana`

/** "día" / "semana": the habit's period, for "3 semanas seguidas". */
export const periodWord = (f: HabitFrequency, n = 1) => `${f.per === 'day' ? 'día' : 'semana'}${n === 1 ? '' : 's'}`

/** Growth stages of the streak plant: seed → sprout → leaves → bud → flower. */
export const PLANT_STAGES = ['Semilla', 'Brote', 'Hojas', 'Capullo', 'En flor'] as const
/** "… para brotar": what reaching each stage means, for the next-stage hint. */
const STAGE_GOAL = ['', 'brotar', 'echar hojas', 'el capullo', 'florecer'] as const
export type PlantStage = 0 | 1 | 2 | 3 | 4

/**
 * Streak needed for each stage (index = stage). A daily habit needs a week of check-ins to bud;
 * a weekly one grows a stage per met week, so it blooms after about a month.
 */
const THRESHOLDS: Record<HabitFrequency['per'], number[]> = {
  day: [0, 1, 3, 7, 14],
  week: [0, 1, 2, 3, 5],
}

export function plantStage(streak: number, f: HabitFrequency): PlantStage {
  const t = THRESHOLDS[f.per]
  let stage = 0
  for (let i = 0; i < t.length; i++) if (streak >= t[i]!) stage = i
  return stage as PlantStage
}

/** "2 días más para el capullo" / null when in full bloom. */
export function nextStageHint(streak: number, f: HabitFrequency): string | null {
  const stage = plantStage(streak, f)
  if (stage >= 4) return null
  const need = THRESHOLDS[f.per][stage + 1]! - streak
  return `${need} ${periodWord(f, need)} más para ${STAGE_GOAL[stage + 1]}`
}

/** Monday of the week containing `d` (weeks run Monday to Sunday, as in the backend). */
export const mondayOf = (d: LocalDate) => addDays(d, -((dayOfWeek(d) + 6) % 7))

export const isHabit = (g: { kind: string }): g is HabitGoal => g.kind === 'habit'
