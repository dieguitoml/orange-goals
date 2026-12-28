import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, CloudOff, Heart, LogOut, RefreshCw, TriangleAlert } from 'lucide-react'
import { sharing } from '@/services/backend'
import { fieldErrors, toastError } from '@/lib/errors'
import { SectionTitle } from '@/components/PageHeader'
import { WhoAmI } from '@/components/content/Author'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/input'
import { useSharing } from './useSharing'

/** Invitations arrive on their own; asking now and then covers the ones that get lost. */
const REFRESH_MS = 15_000

/** Settings → Compartir: the content board with one other person. */
export function SharingSection() {
  const state = useSharing()
  const [busy, setBusy] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'stop' | 'signOut' | null>(null)
  const waiting = state?.phase === 'signedIn' || (state?.phase === 'sharing' && !state.partner?.accepted)

  useEffect(() => {
    if (!waiting || !sharing) return
    void sharing.refresh()
    const timer = setInterval(() => document.visibilityState === 'visible' && void sharing?.refresh(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [waiting])

  if (!sharing || !state?.ready) return null
  const s = sharing

  /** Runs an action; returns the message for the form's field, if the problem is there. */
  async function run(name: string, fn: () => Promise<void>, success?: string): Promise<string | undefined> {
    setBusy(name)
    try {
      await fn()
      if (success) toast.success(success)
    } catch (e) {
      const field = fieldErrors(e)
      if (field) return field.email === 'Own email' ? 'Ese es tu email. Escribe el de la otra persona.' : 'Ese email no parece correcto.'
      toastError(e)
    } finally {
      setBusy(null)
    }
  }

  const { phase, partner, invites, existing } = state
  return (
    <section data-testid="sharing">
      <SectionTitle>Compartir</SectionTitle>
      <Card className="space-y-5">
        {state.ended && (
          <Notice onClose={s.dismissEnded}>Ya no compartes con la otra persona. Todo lo que teníais sigue en este dispositivo.</Notice>
        )}
        {state.expired && <Notice>El periodo de prueba ha terminado y los cambios no se envían. Hay que activar la cuenta en manager.dexie.cloud.</Notice>}
        {!state.expired && state.daysLeft != null && state.daysLeft <= 10 && (
          <Notice>Quedan {state.daysLeft} días de prueba. Después hay que activar la cuenta en manager.dexie.cloud.</Notice>
        )}

        {phase === 'signedOut' && (
          <>
            <Text>
              Comparte tu contenido, tus investigaciones y tus cuentas con otra persona: lo que cambie una lo ve la otra. Tu calendario, tareas, metas, hábitos, libros y notas siguen siendo
              solo tuyos.
            </Text>
            <EmailForm
              id="sharing-email"
              label="Tu email"
              hint="Te enviaremos un código para entrar, sin contraseña."
              action="Continuar"
              busy={busy === 'signIn'}
              onSubmit={(email) => run('signIn', () => s.signIn(email).catch(ignoreCancel))}
            />
          </>
        )}

        {invites.map((invite) => (
          <div key={invite.id} className="space-y-3 rounded-2xl bg-soft p-4">
            <p className="text-[15px] font-medium [overflow-wrap:anywhere]">{invite.from || 'Alguien'} quiere compartir contigo</p>
            <p className="text-[13.5px] leading-relaxed text-muted">
              Se juntarán las tarjetas, las investigaciones y los gastos e ingresos de los dos, y ambos podréis cambiarlas. Los datos de ejemplo se borran.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!!busy} onClick={() => void run('accept', () => s.accept(invite.id), 'Ya estáis compartiendo ✿')}>
                <Heart className="size-4" /> {busy === 'accept' ? 'Conectando…' : 'Aceptar'}
              </Button>
              <Button variant="ghost" disabled={!!busy} onClick={() => void run('reject', () => s.reject(invite.id))}>
                Rechazar
              </Button>
            </div>
          </div>
        ))}

        {phase === 'signedIn' && existing && (
          <div className="space-y-3">
            <Text>Ya compartes con {existing.partner}. Conecta también este dispositivo: se juntará lo que haya en los dos sitios.</Text>
            <div className="flex flex-wrap gap-2">
              <Button disabled={!!busy} onClick={() => void run('resume', s.resume, 'Este dispositivo ya está conectado')}>
                {busy === 'resume' ? 'Conectando…' : 'Conectar este dispositivo'}
              </Button>
              <Button variant="danger" disabled={!!busy} onClick={() => setConfirm('stop')}>
                Dejar de compartir
              </Button>
            </div>
          </div>
        )}

        {phase === 'signedIn' && !existing && (
          <>
            {!invites.length && (
              <Text>
                Invita a la otra persona, o espera aquí su invitación. Al conectar se juntan las tarjetas, las investigaciones y los gastos e ingresos de los dos, y los datos de
                ejemplo se borran. Si quieres, descarga antes una copia más abajo.
              </Text>
            )}
            <EmailForm
              id="sharing-invite"
              label="Email de la otra persona"
              hint="Tiene que entrar en esta misma web con ese email."
              action="Invitar"
              busy={busy === 'invite'}
              disabled={!!busy}
              onSubmit={(email) => run('invite', () => s.invite(email), 'Invitación enviada')}
            />
          </>
        )}

        {phase === 'sharing' && (
          <>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-soft text-primary">
                <Heart className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-medium">{partner ? partner.email : 'Nadie más por ahora'}</div>
                <SyncStatus sync={state.sync} waiting={!!partner && !partner.accepted} />
              </div>
            </div>
            <Text>
              {!partner
                ? 'La otra persona ha dejado de compartir. Deja de compartir tú también para poder invitar a alguien.'
                : partner.accepted
                  ? 'Compartís el contenido, las investigaciones y las cuentas. Si una tarjeta suma a una meta, solo cuenta en las metas de quien la enlazó.'
                  : 'Dile que abra esta misma web, vaya a Ajustes → Compartir y entre con ese email. Allí verá tu invitación.'}
            </Text>
            <WhoAmI />
            <Button variant="danger" disabled={!!busy} onClick={() => setConfirm('stop')}>
              {busy === 'stop' ? 'Un momento…' : partner && !partner.accepted ? 'Cancelar invitación' : 'Dejar de compartir'}
            </Button>
          </>
        )}

        {phase !== 'signedOut' && (
          <div className="flex items-center gap-2 border-t border-border pt-3 text-[13px] text-muted">
            <span className="min-w-0 flex-1 truncate">Has entrado como {state.email}</span>
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => (phase === 'sharing' ? setConfirm('signOut') : void run('signOut', s.signOut))}>
              <LogOut className="size-4" /> Salir
            </Button>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'signOut' ? '¿Salir en este dispositivo?' : '¿Dejar de compartir?'}
        description={
          confirm === 'signOut'
            ? 'Este dispositivo dejará de enviar y recibir cambios. Lo que ya tienes se queda aquí, y podrás volver a conectarlo.'
            : 'Dejaréis de ver los cambios del otro. Cada uno se queda con una copia de todo lo que hay ahora.'
        }
        confirmLabel={confirm === 'signOut' ? 'Salir' : 'Dejar de compartir'}
        destructive
        confirmTestId="confirm-sharing"
        onConfirm={() => {
          const which = confirm
          setConfirm(null)
          if (which === 'signOut') void run('signOut', s.signOut)
          else void run('stop', s.stop, 'Ya no compartís')
        }}
      />
    </section>
  )
}

/** Closing the code sheet rejects the sign-in; that isn't an error. */
const ignoreCancel = (e: unknown) => {
  if (!/cancel|abort/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`)) throw e
}

const Text = ({ children }: { children: ReactNode }) => <p className="text-[14px] leading-relaxed text-muted [overflow-wrap:anywhere]">{children}</p>

function Notice({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div role="status" className="flex items-start gap-2 rounded-2xl bg-soft p-4 text-[13.5px] leading-relaxed">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="shrink-0 font-semibold text-primary">
          Vale
        </button>
      )}
    </div>
  )
}

function SyncStatus({ sync, waiting }: { sync: 'ok' | 'syncing' | 'offline' | 'error'; waiting: boolean }) {
  const [Icon, text] =
    sync === 'offline'
      ? ([CloudOff, 'Sin conexión: se enviará al volver'] as const)
      : sync === 'error'
        ? ([TriangleAlert, 'No se ha podido sincronizar. Se reintentará'] as const)
        : waiting
          ? ([RefreshCw, 'Invitación pendiente'] as const)
          : sync === 'syncing'
            ? ([RefreshCw, 'Sincronizando…'] as const)
            : ([Check, 'Todo al día'] as const)
  return (
    <div className="flex items-center gap-1.5 text-[12.5px] text-muted">
      <Icon className="size-3.5" /> {text}
    </div>
  )
}

function EmailForm({
  id,
  label,
  hint,
  action,
  busy,
  disabled,
  onSubmit,
}: {
  id: string
  label: string
  hint: string
  action: string
  busy: boolean
  disabled?: boolean
  onSubmit: (email: string) => Promise<string | undefined>
}) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(undefined)
    setError(await onSubmit(email))
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <Field label={label} htmlFor={id} hint={hint} error={error}>
        <Input id={id} type="email" autoComplete="off" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button disabled={busy || disabled || !email.trim()}>{busy ? 'Un momento…' : action}</Button>
    </form>
  )
}
