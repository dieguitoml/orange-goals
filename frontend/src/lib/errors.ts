import { isDataError } from '@backend'
import { toast } from 'sonner'

/**
 * Splits a VALIDATION error's details (`"field: message"` strings, zod paths joined with '.')
 * into per-field messages. Anything without a field goes under `_form`.
 */
export function fieldErrors(e: unknown): Record<string, string> | null {
  if (!isDataError(e) || e.code !== 'VALIDATION') return null
  const out: Record<string, string> = {}
  const details = Array.isArray(e.details) ? e.details : []
  for (const d of details) {
    if (typeof d === 'string') {
      const i = d.indexOf(': ')
      const key = i > 0 ? d.slice(0, i) : '_form'
      const msg = i > 0 ? d.slice(i + 2) : d
      out[key] ??= msg
    } else if (d && typeof d === 'object' && 'message' in d) {
      // Tolerate the `{ path, message }` shape too.
      const { path, message } = d as { path?: unknown; message: string }
      const key = Array.isArray(path) ? path.join('.') : typeof path === 'string' && path ? path : '_form'
      out[key] ??= message
    }
  }
  if (Object.keys(out).length === 0) out._form = stripContext(e.message)
  return out
}

/** "Create goal: Progress cannot…" → "Progress cannot…" */
const stripContext = (m: string) => m.replace(/^[A-Z][\w ]{2,30}: /, '')

export function errorMessage(e: unknown): string {
  if (isDataError(e)) {
    switch (e.code) {
      case 'QUOTA':
        return 'El almacenamiento de tu dispositivo está lleno. Exporta una copia y libera un poco de espacio.'
      case 'OFFLINE':
        return 'No se ha podido conectar. Comprueba tu conexión e inténtalo de nuevo.'
      case 'NOT_FOUND':
        return 'Eso ya no existe.'
      default:
        return stripContext(e.message)
    }
  }
  return e instanceof Error ? e.message : 'Algo ha salido mal.'
}

/** NOT_FOUND / CONFLICT / anything else → toast. */
export function toastError(e: unknown) {
  if (isDataError(e) && e.code === 'CONFLICT') toast.error(stripContext(e.message))
  else toast.error(errorMessage(e))
}

/**
 * IndexedDB blocked (Safari private browsing, disabled storage). The backend has no dedicated code
 * for it today (see the contract request), so we look at the code, then at the underlying Dexie error.
 */
export function isStorageUnavailable(e: unknown): boolean {
  if (!e) return false
  const code = (e as { code?: string }).code
  if (code === 'UNAVAILABLE') return true
  const names: string[] = []
  let cur: unknown = e
  for (let i = 0; i < 4 && cur; i++) {
    const c = cur as { name?: string; inner?: unknown; cause?: unknown }
    if (c.name) names.push(c.name)
    cur = c.cause ?? c.inner
  }
  return names.some((n) => ['MissingAPIError', 'OpenFailedError', 'InvalidStateError', 'SecurityError', 'DatabaseClosedError'].includes(n))
}
