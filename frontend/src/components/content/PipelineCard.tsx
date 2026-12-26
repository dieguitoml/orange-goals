import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { ContentStage } from '@backend'
import { SectionTitle } from '@/components/PageHeader'
import { areaStyle } from '@/components/AreaBadge'
import { CONTENT_STAGES, STAGE_META } from '@/lib/content'
import { Emoji } from '@/lib/emoji'

/** Compact count per board stage. Each stage opens the board on that column. */
export function PipelineCard({ counts }: { counts: Record<ContentStage, number> }) {
  return (
    <section className="mt-8">
      <SectionTitle
        action={
          <Link to="/content" className="flex items-center gap-0.5 text-[13px] font-semibold text-muted hover:text-foreground">
            Board <ChevronRight className="size-4" />
          </Link>
        }
      >
        Content pipeline
      </SectionTitle>
      <div className="grid grid-cols-5 gap-2 sm:gap-3">
        {CONTENT_STAGES.map((s) => (
          <Link
            key={s}
            to={`/content?stage=${s}`}
            style={areaStyle({ color: STAGE_META[s].tint })}
            aria-label={`${STAGE_META[s].label}: ${counts[s] ?? 0}`}
            className="area-tint flex flex-col items-center rounded-[22px] px-1 py-3 text-center transition active:scale-[0.97]"
          >
            <Emoji className="text-[18px]">{STAGE_META[s].emoji}</Emoji>
            <span className="tabular mt-1 text-[24px] font-light leading-none">{counts[s] ?? 0}</span>
            <span className="mt-1 w-full truncate text-[11.5px] font-medium text-foreground/65">{STAGE_META[s].short}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
