/**
 * The ONLY place the UI touches the backend. Screens import `api` from here (usually via ./queries).
 *   VITE_USE_MOCK=1 npm run dev   → in-memory demo data (resets on reload)
 *   npm run dev                   → real IndexedDB backend
 * Contract: ../../../goals_app/docs/SERVICE_API.md
 */
import { backend, createMemoryBackend, type GoalsBackend } from '@backend'

export const usingMock = import.meta.env.VITE_USE_MOCK === '1'
export const api: GoalsBackend = usingMock ? createMemoryBackend() : backend
