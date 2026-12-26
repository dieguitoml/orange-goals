import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const KEY = 'goals-theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    /* storage blocked: fall back to the system theme */
  }
  return 'system'
}

/** Applies the theme and remembers it locally so index.html can avoid a flash on load. */
export function applyTheme(pref: ThemePreference) {
  const dark = pref === 'dark' || (pref === 'system' && media().matches)
  document.documentElement.classList.toggle('dark', dark)
  const color = dark ? '#1D1219' : '#FBF0F3'
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
}

export function setThemePreference(pref: ThemePreference) {
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    /* ignore */
  }
  applyTheme(pref)
  listeners.forEach((l) => l())
}

export function watchSystemTheme() {
  const m = media()
  const fn = () => getThemePreference() === 'system' && applyTheme('system')
  m.addEventListener('change', fn)
  return () => m.removeEventListener('change', fn)
}

export const useThemePreference = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    getThemePreference,
    () => 'system' as ThemePreference,
  )
