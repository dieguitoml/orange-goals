/** The two people who share the content board. */
export const PEOPLE = ['Diego', 'Irene'] as const

const TINTS: Record<string, string> = { Diego: '#4F86C6', Irene: '#D9577E' }
export const personTint = (name: string) => TINTS[name] ?? '#A57BC8'
