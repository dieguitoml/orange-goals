import { useSyncExternalStore } from 'react'
import { sharing } from '@/services/backend'

const none = () => () => {}

/** The sharing state, or null where it isn't available (in-memory data). */
export const useSharing = () => useSyncExternalStore(sharing?.subscribe ?? none, () => sharing?.getState() ?? null)
