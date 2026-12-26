import { daysBetween, today, type Goal, type TrendPoint } from '@backend'
import { shortDate } from '@/lib/format'

const W = 320
const H = 140

/**
 * Actual vs plan, in percent of the goal. The plan is the straight line 0 → 100 % from start to
 * deadline; the actual line steps at each day with activity and is held flat up to today.
 */
export function TrendChart({ goal, points, color }: { goal: Goal; points: TrendPoint[]; color: string }) {
  const span = Math.max(1, daysBetween(goal.startDate, goal.deadline))
  const now = today()
  const end = now < goal.deadline ? now : goal.deadline
  const x = (d: string) => (Math.min(span, Math.max(0, daysBetween(goal.startDate, d))) / span) * W
  const y = (p: number) => H - (Math.min(100, Math.max(0, p)) / 100) * H

  const sorted = [...points].sort((a, b) => (a.date < b.date ? -1 : 1))
  let actual = ''
  if (sorted.length) {
    sorted.forEach((p, i) => {
      const px = x(p.date)
      if (i === 0) actual += `M${px},${y(p.percent)}`
      else actual += `H${px}V${y(p.percent)}`
    })
    if (end >= sorted[sorted.length - 1]!.date) actual += `H${x(end)}`
  }
  const last = sorted[sorted.length - 1]
  const started = now >= goal.startDate

  return (
    <figure aria-label="Progreso comparado con el plan">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full overflow-visible" aria-hidden>
          {[25, 50, 75].map((g) => (
            <line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={0} x2={W} y1={H} y2={H} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <line
            x1={0}
            y1={H}
            x2={W}
            y2={0}
            stroke="var(--muted)"
            strokeOpacity={0.7}
            strokeWidth={1.5}
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          {started && (
            <line x1={x(end)} x2={x(end)} y1={0} y2={H} stroke="var(--foreground)" strokeOpacity={0.18} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          )}
          {actual && started && (
            <path d={actual} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {last && started && (
          <span
            className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
            style={{ left: `${(x(end) / W) * 100}%`, top: `${(y(last.percent) / H) * 100}%`, background: color }}
            aria-hidden
          />
        )}
      </div>
      <div className="mt-2 flex justify-between text-[11.5px] text-muted tabular">
        <span>{shortDate(goal.startDate)}</span>
        <span>{shortDate(goal.deadline)}</span>
      </div>
      {!started && <p className="mt-3 text-[12.5px] text-muted">Empieza el {shortDate(goal.startDate)}. La línea se irá llenando desde entonces.</p>}
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[3px] w-4 rounded-full" style={{ background: color }} /> Real
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-[1.5px] border-dashed border-muted" /> Previsto
        </span>
      </figcaption>
    </figure>
  )
}
