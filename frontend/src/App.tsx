import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppShell } from './components/AppShell'
import { ErrorState, LoadingState, StorageUnavailable } from './components/States'
import { PwaUpdater } from './components/PwaUpdater'
import { SharingHost } from './components/sharing/SharingHost'
import { applyTheme, getThemePreference, watchSystemTheme } from './lib/theme'
import { isStorageUnavailable } from './lib/errors'
import { NewGoalProvider } from './lib/newGoal'
import { useInitialize } from './services/queries'
import { OverviewScreen } from './screens/Overview'
import { AreaScreen } from './screens/Area'
import { TodayScreen } from './screens/Today'

const GoalDetailScreen = lazy(() => import('./screens/GoalDetail').then((m) => ({ default: m.GoalDetailScreen })))
const ContentScreen = lazy(() => import('./screens/Content').then((m) => ({ default: m.ContentScreen })))
const ResearchScreen = lazy(() => import('./screens/Research').then((m) => ({ default: m.ResearchScreen })))
const MoneyScreen = lazy(() => import('./screens/Money').then((m) => ({ default: m.MoneyScreen })))
const CalendarScreen = lazy(() => import('./screens/Calendar').then((m) => ({ default: m.CalendarScreen })))
const BooksScreen = lazy(() => import('./screens/Books').then((m) => ({ default: m.BooksScreen })))
const SettingsScreen = lazy(() => import('./screens/Settings').then((m) => ({ default: m.SettingsScreen })))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
})

function ThemeSync() {
  useEffect(() => {
    applyTheme(getThemePreference())
    return watchSystemTheme()
  }, [])
  return null
}

/** Opens the database before anything renders, so a blocked IndexedDB shows one clear notice. */
function StorageGate({ children }: { children: ReactNode }) {
  const init = useInitialize()
  if (init.isPending)
    return (
      <div className="mx-auto max-w-lg px-4 pt-24">
        <LoadingState rows={3} />
      </div>
    )
  if (init.isError) {
    if (isStorageUnavailable(init.error)) return <StorageUnavailable error={init.error} />
    return (
      <div className="mx-auto max-w-lg px-4 pt-24">
        <ErrorState error={init.error} onRetry={() => void init.refetch()} />
      </div>
    )
  }
  return <>{children}</>
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      <StorageGate>
        <HashRouter>
          <NewGoalProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<TodayScreen />} />
                <Route path="overview" element={<OverviewScreen />} />
                <Route path="area/:areaId" element={<AreaScreen />} />
                <Route path="content" element={<Lazy><ContentScreen /></Lazy>} />
                <Route path="research" element={<Lazy><ResearchScreen /></Lazy>} />
                <Route path="money" element={<Lazy><MoneyScreen /></Lazy>} />
                <Route path="calendar" element={<Lazy><CalendarScreen /></Lazy>} />
                <Route path="books" element={<Lazy><BooksScreen /></Lazy>} />
                <Route path="goal/:goalId" element={<Lazy><GoalDetailScreen /></Lazy>} />
                <Route path="settings" element={<Lazy><SettingsScreen /></Lazy>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </NewGoalProvider>
        </HashRouter>
        <SharingHost />
      </StorageGate>
      <Toaster
        position="top-center"
        offset="calc(env(safe-area-inset-top) + 12px)"
        toastOptions={{ className: '!rounded-2xl !border-0 !bg-surface !text-foreground !shadow-[0_14px_40px_-16px_rgba(120,40,80,0.35)]' }}
      />
      <PwaUpdater />
    </QueryClientProvider>
  )
}

const Lazy = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<LoadingState rows={4} className="pt-6" />}>{children}</Suspense>
)
