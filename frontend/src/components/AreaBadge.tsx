import type { CSSProperties } from 'react'
import type { Area } from '@backend'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

/** Sets `--area` so `.area-tint` can derive a pastel card tint from the area's color. */
export const areaStyle = (area?: Pick<Area, 'color'>) => ({ '--area': area?.color ?? '#9a9a90' }) as CSSProperties

export function AreaBadge({ area, className }: { area?: Area; className?: string }) {
  return (
    <span style={areaStyle(area)} className={cn('area-tint grid size-10 shrink-0 place-items-center rounded-2xl', className)}>
      <Emoji className="text-[18px]">{area?.emoji ?? '🎯'}</Emoji>
    </span>
  )
}
