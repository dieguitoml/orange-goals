import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, sharing } from '@/services/backend'
import { useSettings } from '@/services/queries'
import { useSharing } from '@/components/sharing/useSharing'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented'
import { toastError } from '@/lib/errors'
import { PEOPLE, personTint } from '@/lib/people'
import { cn } from '@/lib/utils'

/** Whose idea a card is. */
export function AuthorChip({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn('max-w-full truncate rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-foreground', className)}
      style={{ background: `color-mix(in oklab, ${personTint(name)} 26%, var(--surface))` }}
    >
      {name}
    </span>
  )
}

export function PersonPicker({ label, value, onChange }: { label: string; value: string | undefined; onChange: (name: string) => void }) {
  return <SegmentedControl<string> label={label} value={value ?? ''} onChange={onChange} options={PEOPLE.map((p) => ({ value: p, label: p }))} />
}

/** Says who uses this device: signs new cards, and the shared ones this person had already added. */
function useSetMe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, previous }: { name: string; previous?: string }) => {
      await api.updateSettings({ me: name })
      await sharing?.signCards(name, previous)
    },
    onError: toastError,
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'init' }),
  })
}

/** "¿Quién eres?": on the board it only shows until it is answered. */
export function WhoAmI({ once }: { once?: boolean }) {
  const settings = useSettings()
  const shared = useSharing()?.phase === 'sharing'
  const setMe = useSetMe()
  const me = settings.data?.me
  const choose = (name: string) => name !== me && !setMe.isPending && setMe.mutate({ name, previous: me })
  if (!shared || !settings.data || (once && me)) return null
  return (
    <div className={cn(once && 'mb-4 rounded-3xl bg-soft p-4')} data-testid="who-am-i">
      <p className="mb-2 text-[13.5px] leading-relaxed">
        <span className="font-semibold">¿Quién usa este dispositivo?</span> <span className="text-muted">Tus tarjetas llevarán tu nombre.</span>
      </p>
      {once ? (
        <div className="grid grid-cols-2 gap-2">
          {PEOPLE.map((name) => (
            <Button key={name} disabled={setMe.isPending} onClick={() => choose(name)}>
              {name}
            </Button>
          ))}
        </div>
      ) : (
        <PersonPicker label="Quién usa este dispositivo" value={setMe.isPending ? setMe.variables.name : me} onChange={choose} />
      )}
    </div>
  )
}
