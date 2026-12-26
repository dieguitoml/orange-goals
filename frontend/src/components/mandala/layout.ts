import type { CSSProperties } from 'react'
import { MANDALA_SIZE, type Mandala } from '@backend'

/** What a 3×3 block edits: the center (main goal and focus areas) or one focus area, 0–7. */
export type Block = 'center' | number

/** One hue per focus area, so an outer block can be matched with its cell in the center. */
const COLORS = ['#F28B6B', '#E8A23A', '#8DB57E', '#E0607E', '#6FB3A8', '#C76BA6', '#8A9BE0', '#A57BC8']

/** Reading order of a 3×3 square, with the center in the middle. */
export const SQUARE: readonly Block[] = [0, 1, 2, 3, 'center', 4, 5, 6, 7]
export const INDEXES = Array.from({ length: MANDALA_SIZE }, (_, i) => i)

export const pillarStyle = (index: number) => ({ '--area': COLORS[index], '--tint-strength': '26%' }) as CSSProperties

export const pillarName = (chart: Mandala, index: number) => chart.pillars[index].title || `Área clave ${index + 1}`

export function countActions(pillars: Mandala['pillars']) {
  const actions = pillars.flatMap((p) => p.actions).filter((a) => a.title)
  return { planned: actions.length, done: actions.filter((a) => a.done).length }
}
