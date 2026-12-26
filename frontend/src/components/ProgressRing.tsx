import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Thin, calm progress ring. `value` and `expected` are 0–100. The expected value is drawn as a
 * small tick across the track (where a straight-line plan would be today).
 */
export function ProgressRing({
  value,
  expected,
  size = 120,
  stroke = 10,
  color = 'var(--primary)',
  trackColor = 'var(--track)',
  children,
  className,
  label,
}: {
  value: number
  expected?: number
  size?: number
  stroke?: number
  color?: string
  trackColor?: string
  children?: ReactNode
  className?: string
  label?: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.min(100, Math.max(0, value))
  const center = size / 2
  let tick: ReactNode = null
  if (expected != null) {
    const angle = (Math.min(100, Math.max(0, expected)) / 100) * 2 * Math.PI - Math.PI / 2
    const inner = r - stroke / 2 - 3
    const outer = r + stroke / 2 + 3
    tick = (
      <line
        x1={center + inner * Math.cos(angle)}
        y1={center + inner * Math.sin(angle)}
        x2={center + outer * Math.cos(angle)}
        y2={center + outer * Math.sin(angle)}
        stroke="var(--foreground)"
        strokeOpacity={0.55}
        strokeWidth={2}
        strokeLinecap="round"
      />
    )
  }
  return (
    <div
      className={cn('relative inline-grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${Math.round(v)} % completado`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
        <circle cx={center} cy={center} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          transform={`rotate(-90 ${center} ${center})`}
          style={{ transition: 'stroke-dasharray 600ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
          opacity={v === 0 ? 0 : 1}
        />
        {tick}
      </svg>
      <div className="relative flex flex-col items-center text-center">{children}</div>
    </div>
  )
}

/** Big light-weight number with a small raised % sign, as in the style reference. */
export function RingPercent({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('tabular flex items-start font-light leading-none tracking-tight', className)}>
      {Math.round(value)}
      <span className="ml-0.5 mt-[0.12em] text-[0.4em] font-normal">%</span>
    </span>
  )
}

/** Horizontal bar with an "expected" tick. */
export function ProgressBar({
  value,
  expected,
  color = 'var(--primary)',
  className,
}: {
  value: number
  expected?: number
  color?: string
  className?: string
}) {
  const v = Math.min(100, Math.max(0, value))
  return (
    <div className={cn('relative h-2 w-full rounded-full bg-track', className)} aria-hidden>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: color }} />
      {expected != null && (
        <div
          className="absolute -top-1 h-4 w-[2px] -translate-x-1/2 rounded-full bg-foreground/55"
          style={{ left: `${Math.min(100, Math.max(0, expected))}%` }}
        />
      )}
    </div>
  )
}
