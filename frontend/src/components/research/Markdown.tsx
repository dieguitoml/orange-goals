import type { MouseEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'
import { rehypeSections } from './sections'

const CARD = 'scroll-mt-4 space-y-3.5 rounded-[var(--radius-card)] p-5 sm:p-7'
const SECTION: Record<string, string> = {
  lead: 'bg-gradient-to-br from-soft to-surface-2 text-[16.5px] leading-relaxed ring-1 ring-primary/15 [&_strong]:text-primary',
  sources: 'bg-surface-2/60 text-[13.5px] [&_ul]:space-y-0',
}

/** The index: goes to the section with the same position as the button. */
function goToSection(e: MouseEvent<HTMLElement>) {
  const button = (e.target as HTMLElement).closest('button')
  if (!button) return
  const index = [...e.currentTarget.querySelectorAll('button')].indexOf(button)
  const parts = e.currentTarget.parentElement?.querySelectorAll('section:not([data-kind="lead"])')
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  parts?.[index]?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
}

/** Markdown as Claude writes it: headings, lists, tables, code. HTML inside is never rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="research-doc space-y-4 text-[15px] leading-relaxed [overflow-wrap:anywhere]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSections]}
        components={{
          section: ({ children, node }) => {
            // Footnotes come with a section of their own, without a kind.
            const kind = String(node?.properties.dataKind ?? 'part')
            return (
              <section data-kind={kind} className={cn(CARD, SECTION[kind] ?? 'bg-surface shadow-card')}>
                {children}
              </section>
            )
          },
          nav: ({ children }) => (
            <nav aria-label="Índice" onClick={goToSection} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              {children}
            </nav>
          ),
          button: ({ children }) => (
            <button type="button" className="min-h-10 shrink-0 rounded-full bg-surface px-4 text-[13.5px] font-medium shadow-card transition hover:text-primary active:scale-[0.97]">
              {children}
            </button>
          ),
          h1: ({ children }) => <h2 className="font-display text-[22px] font-medium leading-tight tracking-tight">{children}</h2>,
          h2: ({ children }) => <h3 className="font-display text-[20px] font-medium leading-tight tracking-tight">{children}</h3>,
          h3: ({ children }) => <h4 className="pt-1 text-[15.5px] font-semibold">{children}</h4>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline decoration-primary/35 underline-offset-[3px] hover:decoration-primary">
              {children}
            </a>
          ),
          // Remote images would tell their server who is reading: link to them instead.
          img: ({ src, alt }) =>
            typeof src === 'string' ? (
              <a href={src} target="_blank" rel="noreferrer" className="text-primary underline">
                {alt || 'Ver imagen'}
              </a>
            ) : null,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
