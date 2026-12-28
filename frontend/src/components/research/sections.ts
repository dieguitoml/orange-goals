/** Turns a flat Markdown document into sections, so each one can be shown as its own card. */

/** The part of a rendered (hast) node that is used here. */
interface Node {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: Node[]
}

const isElement = (node: Node, ...names: string[]) => node.type === 'element' && names.includes(node.tagName ?? '')
const text = (node: Node): string => node.value ?? (node.children ?? []).map(text).join('')
const element = (tagName: string, properties: Record<string, unknown>, children: Node[]): Node => ({ type: 'element', tagName, properties, children })
const hasContent = (nodes: Node[]) => nodes.some((n) => n.type === 'element')

/** On a phone each row is a small card, so its cells need to say which column they belong to. */
function labelCells(node: Node) {
  if (isElement(node, 'table')) {
    const rows: Node[] = []
    const collect = (n: Node) => (isElement(n, 'tr') ? rows.push(n) : n.children?.forEach(collect))
    collect(node)
    const labels = (rows[0]?.children ?? []).filter((c) => isElement(c, 'th')).map((c) => text(c).trim())
    for (const row of rows.slice(1)) {
      row.children?.filter((c) => isElement(c, 'td')).forEach((cell, i) => {
        cell.properties = { ...cell.properties, dataLabel: labels[i] ?? '' }
      })
    }
    return
  }
  node.children?.forEach(labelCells)
}

/**
 * Rehype plugin. Splits at the highest heading level used at least twice; what comes before is the
 * lead. A document without such headings stays whole. `nav` is only ever made here: HTML written in
 * the document is never turned into elements.
 */
export function rehypeSections() {
  return (tree: Node) => {
    labelCells(tree)
    const nodes = tree.children ?? []
    const level = ['h1', 'h2', 'h3'].find((name) => nodes.filter((n) => isElement(n, name)).length > 1)
    if (!level) {
      tree.children = [element('section', { dataKind: 'whole' }, nodes)]
      return
    }
    const first = nodes.findIndex((n) => isElement(n, level))
    const lead = nodes.slice(0, first)
    const sections: Node[] = []
    for (const node of nodes.slice(first)) {
      if (isElement(node, level)) sections.push(element('section', { dataKind: 'part' }, []))
      sections.at(-1)!.children!.push(node)
    }
    for (const section of sections) {
      if (/^(fuentes|sources|referencias|enlaces)\b/i.test(text(section.children![0]!).trim())) section.properties = { dataKind: 'sources' }
    }
    tree.children = [
      ...(hasContent(lead) ? [element('section', { dataKind: 'lead' }, lead)] : []),
      ...(sections.length > 2 ? [element('nav', {}, sections.map((s) => element('button', {}, [{ type: 'text', value: text(s.children![0]!).trim() }])))] : []),
      ...sections,
    ]
  }
}
