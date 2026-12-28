import { Plus, Settings } from 'lucide-react'
import { NavLink, Outlet, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { useAreas } from '@/services/queries'
import { usingMock } from '@/services/backend'
import { useNewGoal } from '@/lib/newGoal'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

const pill = (active: boolean) =>
  cn(
    'flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition-colors',
    active ? 'bg-ink text-ink-foreground' : 'text-muted hover:bg-surface-2 hover:text-foreground',
  )

/** Pill tabs: Hoy · Resumen · areas… · Contenido · Investigaciones · Cuentas · Calendario · Libros. Scrolls horizontally on a phone. */
function AreaTabs() {
  const areas = useAreas()
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [pathname, areas.data])
  return (
    <nav aria-label="Secciones" className="-mx-4 sm:mx-0">
      <div ref={ref} className="no-scrollbar flex gap-1 overflow-x-auto px-4 py-1 sm:flex-wrap sm:px-0">
        <NavLink to="/" end className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">☀️</Emoji>
          Hoy
        </NavLink>
        <NavLink to="/overview" className={({ isActive }) => pill(isActive)}>
          Resumen
        </NavLink>
        {areas.data?.map((a) => (
          <NavLink key={a.id} to={`/area/${a.id}`} className={({ isActive }) => pill(isActive)}>
            <Emoji className="text-[15px]">{a.emoji}</Emoji>
            {a.name}
          </NavLink>
        ))}
        <NavLink to="/content" className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">🎥</Emoji>
          Contenido
        </NavLink>
        <NavLink to="/research" className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">🔎</Emoji>
          Investigaciones
        </NavLink>
        <NavLink to="/money" className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">🧾</Emoji>
          Cuentas
        </NavLink>
        <NavLink to="/calendar" className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">🗓️</Emoji>
          Calendario
        </NavLink>
        <NavLink to="/books" className={({ isActive }) => pill(isActive)}>
          <Emoji className="text-[15px]">📚</Emoji>
          Libros
        </NavLink>
      </div>
    </nav>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const newGoal = useNewGoal()
  const areaMatch = useMatch('/area/:areaId')
  const onSettings = pathname.startsWith('/settings')
  const onGoal = pathname.startsWith('/goal/')
  const onContent = pathname.startsWith('/content')
  const onPlans = pathname === '/' || pathname.startsWith('/calendar')
  const onResearch = pathname.startsWith('/research')
  const onMoney = pathname.startsWith('/money')
  const onBooks = pathname.startsWith('/books')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  /** Content, research, money, plans and books open their "new" sheet from a `new=1` URL param on their own screen. */
  const openNew = () => {
    const next = new URLSearchParams(params)
    next.set('new', '1')
    navigate(`${pathname}?${next}`, { replace: true })
  }
  // The board needs room for five columns on a desktop.
  const width = onContent ? 'lg:max-w-6xl' : 'lg:max-w-4xl'
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="min-h-dvh">
      <div className="sticky top-0 z-30 bg-background/85 pt-[var(--safe-top)] backdrop-blur-xl backdrop-saturate-150">
        <div className={cn('mx-auto w-full max-w-lg px-4 sm:px-6', width)}>
          <div className="flex h-14 items-center justify-between">
            <NavLink to="/" className="flex items-center gap-2">
              <span className="font-display px-1 text-[19px] font-semibold tracking-tight">
                Metas <span className="text-primary">2027</span>
                <span aria-hidden className="ml-1 text-[15px] text-primary/70">✿</span>
              </span>
              {usingMock && <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-semibold text-primary">Prueba</span>}
            </NavLink>
            <NavLink
              to="/settings"
              aria-label="Ajustes"
              className={cn(
                'grid size-10 place-items-center rounded-full bg-surface text-muted transition hover:text-foreground active:scale-95',
                onSettings && 'bg-ink text-ink-foreground hover:text-ink-foreground',
              )}
            >
              <Settings className="size-[18px]" />
            </NavLink>
          </div>
          {!onSettings && !onGoal && (
            <div className="pb-3">
              <AreaTabs />
            </div>
          )}
        </div>
      </div>
      <main className={cn('mx-auto w-full max-w-lg px-4 pb-[calc(var(--safe-bottom)+104px)] pt-2 sm:px-6', width)}>
        <Outlet />
      </main>
      {!onSettings && !onGoal && (
        <button
          type="button"
          onClick={() => (onContent || onResearch || onMoney || onPlans || onBooks ? openNew() : newGoal(areaMatch?.params.areaId))}
          className={cn(
            'fixed bottom-[calc(var(--safe-bottom)+20px)] z-40 flex h-14 items-center gap-2 rounded-full bg-ink pl-5 pr-6 text-[15px] font-semibold text-ink-foreground shadow-[0_14px_30px_-12px_rgba(150,40,90,0.45)] transition active:scale-95',
            onContent ? 'right-[max(20px,calc((100vw-72rem)/2+20px))]' : 'right-[max(20px,calc((100vw-56rem)/2+20px))]',
          )}
        >
          <Plus className="size-5" strokeWidth={2.4} /> {onContent ? 'Nueva idea' : onResearch ? 'Nueva investigación' : onMoney ? 'Nuevo movimiento' : onPlans ? 'Nuevo plan' : onBooks ? 'Nuevo libro' : 'Nueva meta'}
        </button>
      )}
    </div>
  )
}
