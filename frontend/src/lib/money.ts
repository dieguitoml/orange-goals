import type { MovementType } from '@backend'

const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' } as Intl.NumberFormatOptions)

/** Cents → "1.234,50 €". */
export const euros = (cents: number) => euro.format(cents / 100).replace('-', '−')
/** With its direction: "+20,00 €" or "−20,00 €". */
export const signedEuros = (cents: number) => (cents > 0 ? '+' : '') + euros(cents)
/** Cents → what goes in the field: "12,50". */
export const amountText = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2).replace('.', ',') : String(cents / 100))

/**
 * What someone types → cents, or null. Takes "12,5", "12.50", "1.234,56" and "1.234" (thousands,
 * as written in Spain).
 */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[\s€]/g, '')
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s) ?? /^(\d+)\.(\d{1,2})$/.exec(s)
  if (!m) return null
  const cents = Number(m[1]!.replaceAll('.', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return cents > 0 && cents <= 1_000_000_000 ? cents : null
}

const CATEGORY: Record<MovementType, Record<string, { label: string; emoji: string }>> = {
  expense: {
    home: { label: 'Casa', emoji: '🏠' },
    groceries: { label: 'Súper', emoji: '🛒' },
    eatingOut: { label: 'Comer fuera', emoji: '🍝' },
    transport: { label: 'Transporte', emoji: '🚌' },
    health: { label: 'Salud', emoji: '💊' },
    sport: { label: 'Deporte', emoji: '👟' },
    shopping: { label: 'Compras', emoji: '🛍️' },
    leisure: { label: 'Ocio', emoji: '🍿' },
    travel: { label: 'Viajes', emoji: '✈️' },
    subscriptions: { label: 'Suscripciones', emoji: '📺' },
    content: { label: 'Contenido', emoji: '🎥' },
    gifts: { label: 'Regalos', emoji: '🎁' },
    other: { label: 'Otros', emoji: '✨' },
  },
  income: {
    salary: { label: 'Nómina', emoji: '💼' },
    collabs: { label: 'Colaboraciones', emoji: '🤝' },
    sales: { label: 'Ventas', emoji: '🏷️' },
    refund: { label: 'Devolución', emoji: '↩️' },
    gifts: { label: 'Regalos', emoji: '🎁' },
    other: { label: 'Otros', emoji: '✨' },
  },
}
export const categoryMeta = (type: MovementType, id: string) => CATEGORY[type][id] ?? { label: 'Otra', emoji: '✨' }
