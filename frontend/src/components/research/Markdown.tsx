import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Markdown as Claude writes it: headings, lists, tables, code. HTML inside is never rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-3.5 text-[15px] leading-relaxed [overflow-wrap:anywhere] [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_code]:rounded-md [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:text-[13px] [&_hr]:border-border [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-2xl [&_pre]:bg-surface-2 [&_pre]:p-3 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h2 className="font-display pt-2 text-[21px] font-medium leading-tight">{children}</h2>,
          h2: ({ children }) => <h3 className="font-display pt-2 text-[18px] font-medium leading-tight">{children}</h3>,
          h3: ({ children }) => <h4 className="pt-1 text-[15.5px] font-semibold">{children}</h4>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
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
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[13.5px]">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="min-w-24 border-b border-border px-2 py-1.5 text-left font-semibold">{children}</th>,
          td: ({ children }) => <td className="border-b border-border px-2 py-1.5 align-top">{children}</td>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
