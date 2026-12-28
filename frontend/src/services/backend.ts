/**
 * The ONLY place the UI touches the backend. Screens import `api` from here (usually via ./queries).
 *   VITE_USE_MOCK=1 npm run dev   → in-memory demo data (resets on reload)
 *   npm run dev                   → real IndexedDB backend
 * Contract: ../../../goals_app/docs/SERVICE_API.md
 */
import { backend, createMemoryBackend, sharing as realSharing, type GoalsBackend, type Sharing } from '@backend'

export const usingMock = import.meta.env.VITE_USE_MOCK === '1'
export const api: GoalsBackend = usingMock ? createMemoryBackend() : backend
/** Sharing content and calendar with someone else. Not available with the in-memory data. */
export const sharing: Sharing | null = usingMock ? null : realSharing
