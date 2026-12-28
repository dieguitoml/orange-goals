import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { SharingPrompt } from '@backend'
import { sharing } from '@/services/backend'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { useSharing } from './useSharing'

const ERRORS: Record<string, string> = {
  INVALID_OTP: 'Ese código no es correcto o ha caducado. Revisa el último email.',
  INVALID_EMAIL: 'Ese email no parece correcto.',
  USER_NOT_REGISTERED: 'Ese email no tiene permiso para entrar en esta app.',
  USER_NOT_ACCEPTED: 'Ese email no tiene permiso para entrar en esta app.',
  USER_DEACTIVATED: 'Esta cuenta está desactivada.',
  NO_SEATS_AVAILABLE: 'No quedan plazas libres para compartir.',
  LICENSE_LIMIT_REACHED: 'No quedan plazas libres para compartir.',
}
const describe = (code?: string) => (code ? (ERRORS[code] ?? 'No se ha podido entrar. Inténtalo de nuevo.') : undefined)

/** Keeps sharing running on every screen: refreshes what is shown and asks for the code when needed. */
export function SharingHost() {
  const qc = useQueryClient()
  const prompt = useSharing()?.prompt

  useEffect(() => {
    if (!sharing) return
    void sharing.start().catch((e: unknown) => console.warn('Sharing could not start', e))
    return sharing.onChange(() => void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'init' }))
  }, [qc])

  return (
    <Sheet
      open={!!prompt}
      onOpenChange={(o) => !o && prompt?.cancel()}
      title={prompt?.type === 'message' ? 'No se ha podido entrar' : prompt?.type === 'email' ? 'Vuelve a entrar' : 'Mira tu email'}
    >
      {prompt && <PromptForm key={`${prompt.type}${prompt.error ?? ''}`} prompt={prompt} />}
    </Sheet>
  )
}

function PromptForm({ prompt }: { prompt: SharingPrompt }) {
  const [value, setValue] = useState('')
  const [sent, setSent] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (prompt.type !== 'message' && !value.trim()) return
    setSent(true)
    if (prompt.type === 'message') prompt.submit()
    else prompt.submit(value)
  }

  if (prompt.type === 'message')
    return (
      <form onSubmit={submit} className="space-y-5 pb-2">
        <p className="text-[15px] leading-relaxed text-muted">{describe(prompt.error)}</p>
        <Button className="w-full">Entendido</Button>
      </form>
    )
  const code = prompt.type === 'code'
  return (
    <form onSubmit={submit} className="space-y-5 pb-2">
      <p className="text-[15px] leading-relaxed text-muted">
        {code
          ? `Te hemos enviado un código${prompt.email ? ` a ${prompt.email}` : ''}. Si no lo ves, mira en spam.`
          : 'Tu sesión para compartir ha caducado. Escribe tu email y te enviaremos un código nuevo.'}
      </p>
      <Field label={code ? 'Código' : 'Tu email'} htmlFor="sharing-prompt" error={describe(prompt.error)}>
        <Input
          id="sharing-prompt"
          type={code ? 'text' : 'email'}
          autoComplete={code ? 'one-time-code' : 'email'}
          autoCapitalize="none"
          autoCorrect="off"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </Field>
      <Button className="w-full" disabled={sent || !value.trim()}>
        {sent ? 'Comprobando…' : code ? 'Entrar' : 'Enviar código'}
      </Button>
    </form>
  )
}
