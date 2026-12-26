import { PLANT_STAGES, type PlantStage } from '@/lib/habits'
import { cn } from '@/lib/utils'

/** A leaf pointing right from the origin, `l` long. Rotate it into place. */
const leaf = (l: number) => `M0 0C${l * 0.3} ${-l * 0.36} ${l * 0.75} ${-l * 0.36} ${l} 0C${l * 0.75} ${l * 0.3} ${l * 0.3} ${l * 0.3} 0 0Z`

function Leaf({ x, y, l, angle, tone = 1 }: { x: number; y: number; l: number; angle: number; tone?: 1 | 2 }) {
  return <path d={leaf(l)} transform={`translate(${x} ${y}) rotate(${angle})`} fill={tone === 1 ? 'var(--plant-leaf)' : 'var(--plant-leaf-2)'} />
}

/** Stem from the soil up to `top`, with a slight sway. */
const Stem = ({ top }: { top: number }) => (
  <path d={`M40 53C38.5 ${53 - (53 - top) * 0.4} 41.5 ${53 - (53 - top) * 0.7} 40 ${top}`} stroke="var(--plant-leaf)" strokeWidth={2.4} strokeLinecap="round" fill="none" />
)

/**
 * The habit's streak plant: seed → sprout → leaves → bud → flower. Pure inline SVG; its colors are
 * CSS variables (see index.css) so it sits well in light and dark mode. It re-grows with a small
 * pop when the stage changes.
 */
export function Plant({ stage, size = 64, className }: { stage: PlantStage; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role="img"
      aria-label={`Planta de la racha: ${PLANT_STAGES[stage]}`}
      className={cn('shrink-0 overflow-visible', className)}
    >
      <g key={stage} className="plant-grow">
        {stage === 0 && (
          <>
            <ellipse cx={40} cy={49.6} rx={3.6} ry={2.6} transform="rotate(-24 40 49.6)" fill="var(--plant-seed)" />
            <path d="M41.6 46.8c.8-1.4 2.2-2.2 3.6-2.1" stroke="var(--plant-leaf)" strokeWidth={1.6} strokeLinecap="round" fill="none" opacity={0.8} />
          </>
        )}
        {stage === 1 && (
          <>
            <Stem top={43} />
            <Leaf x={40} y={44} l={9} angle={-150} />
            <Leaf x={40} y={44} l={9} angle={-30} tone={2} />
          </>
        )}
        {stage === 2 && (
          <>
            <Stem top={31} />
            <Leaf x={40} y={46} l={13} angle={-160} />
            <Leaf x={40} y={44} l={13} angle={-22} tone={2} />
            <Leaf x={40} y={37} l={10} angle={-140} tone={2} />
            <Leaf x={40.5} y={35} l={10} angle={-38} />
            <Leaf x={40} y={31.5} l={6} angle={-90} />
          </>
        )}
        {stage === 3 && (
          <>
            <Stem top={25} />
            <Leaf x={40} y={47} l={14} angle={-162} />
            <Leaf x={40} y={45} l={14} angle={-20} tone={2} />
            <Leaf x={40} y={38} l={11} angle={-142} tone={2} />
            <Leaf x={40.5} y={36} l={11} angle={-36} />
            <path d="M40 13c3.6 3 5 6.4 5 9.2 0 2.8-2.2 4.6-5 4.6s-5-1.8-5-4.6c0-2.8 1.4-6.2 5-9.2Z" fill="var(--plant-petal)" />
            <path d="M35.4 22.8c1.6 1.2 3 3 4.6 4.4 1.6-1.4 3-3.2 4.6-4.4-.6 3-2.2 4.6-4.6 4.8-2.4-.2-4-1.8-4.6-4.8Z" fill="var(--plant-leaf)" />
          </>
        )}
        {stage === 4 && (
          <>
            <Stem top={22} />
            <Leaf x={40} y={47} l={15} angle={-164} />
            <Leaf x={40} y={45} l={15} angle={-18} tone={2} />
            <Leaf x={40} y={38} l={12} angle={-144} tone={2} />
            <Leaf x={40.5} y={36} l={12} angle={-34} />
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse key={a} cx={40} cy={10.5} rx={4.6} ry={6.4} transform={`rotate(${a} 40 17)`} fill="var(--plant-petal)" />
            ))}
            <circle cx={40} cy={17} r={4} fill="var(--plant-center)" />
          </>
        )}
      </g>
      {/* Pot */}
      <path d="M23 56h34l-3.4 18.2A3 3 0 0 1 50.7 77H29.3a3 3 0 0 1-2.9-2.8L23 56Z" fill="var(--plant-pot)" />
      <rect x={20} y={51} width={40} height={7.5} rx={3.2} fill="var(--plant-pot-rim)" />
      <ellipse cx={40} cy={52.6} rx={16.5} ry={1.8} fill="var(--plant-soil)" />
    </svg>
  )
}
