import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ChevronDown, ChevronUp, Download, HardDrive, Monitor, Moon, Pencil, Plus, RotateCcw, Sun, Trash, Upload } from 'lucide-react'
import { APP_VERSION, BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, SEED_AREAS, today, type Area, type BackupFile, type ImportMode } from '@backend'
import { api, usingMock } from '@/services/backend'
import { useAreas, useCreateArea, useDashboard, useDeleteArea, useDemoStatus, useImportData, useSettings, useStorageEstimate, useUpdateArea, useUpdateSettings } from '@/services/queries'
import { SharingSection } from '@/components/sharing/SharingSection'
import { useSharing } from '@/components/sharing/useSharing'
import { ClearDemoDialog } from '@/components/demo/DemoData'
import { GoalPicker } from '@/components/content/GoalPicker'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Field, FieldError, Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { ConfirmDialog } from '@/components/ui/dialog'
import { PageHeader, SectionTitle } from '@/components/PageHeader'
import { AreaBadge, areaStyle } from '@/components/AreaBadge'
import { LoadingState } from '@/components/States'
import { setThemePreference, useThemePreference, type ThemePreference } from '@/lib/theme'
import { errorMessage, fieldErrors, toastError } from '@/lib/errors'
import { formatBytes } from '@/lib/format'
import { useQueryClient } from '@tanstack/react-query'
import { Emoji } from '@/lib/emoji'
import { cn } from '@/lib/utils'

export function SettingsScreen() {
  const sharing = useSharing()?.phase === 'sharing'
  return (
    <div className="animate-fade-up space-y-8">
      <PageHeader back title="Ajustes" />
      <DemoSection />
      <SharingSection />
      <Appearance />
      <AreasSection />
      <ContentSection />
      <BackupSection />
      <StorageSection />
      <p className="pb-4 text-center text-[12px] text-muted">
        Metas 2027 · v{APP_VERSION} · {usingMock ? 'modo prueba (en memoria, se reinicia al recargar)' : sharing ? 'contenido, investigaciones y cuentas compartidos, el resto solo en este dispositivo' : 'guardado solo en este dispositivo'}
      </p>
    </div>
  )
}

function Appearance() {
  const theme = useThemePreference()
  return (
    <section>
      <SectionTitle>Apariencia</SectionTitle>
      <SegmentedControl<ThemePreference>
        label="Tema"
        value={theme}
        onChange={setThemePreference}
        options={[
          { value: 'system', label: 'Sistema', icon: <Monitor className="size-4" /> },
          { value: 'light', label: 'Claro', icon: <Sun className="size-4" /> },
          { value: 'dark', label: 'Oscuro', icon: <Moon className="size-4" /> },
        ]}
      />
    </section>
  )
}

// ── Example data ─────────────────────────────────────────────────────────

/** Shown only while the first-start example data is in the app. */
function DemoSection() {
  const status = useDemoStatus()
  const [confirming, setConfirming] = useState(false)
  if (!status.data?.active) return null
  return (
    <section>
      <SectionTitle>Datos de ejemplo</SectionTitle>
      <Card className="space-y-4 bg-soft shadow-none">
        <p className="text-[14px] leading-relaxed text-foreground/80">
          Hemos llenado la app con ejemplos para que veas cómo funciona todo. Cuando quieras empezar con lo tuyo, bórralos: lo que hayas
          creado tú se queda.
        </p>
        <Button onClick={() => setConfirming(true)}>
          <Trash className="size-4" /> Borrar datos de ejemplo
        </Button>
      </Card>
      <ClearDemoDialog open={confirming} onOpenChange={setConfirming} />
    </section>
  )
}

// ── Content ──────────────────────────────────────────────────────────────

function ContentSection() {
  return (
    <section>
      <SectionTitle>Contenido y libros</SectionTitle>
      <Card className="space-y-5">
        <DefaultGoalField
          field="contentGoalId"
          id="s-content-goal"
          label="Meta por defecto para publicaciones"
          hint="Las tarjetas nuevas suman a esta meta cuando las publicas. Elige un hábito o una meta que se vaya sumando."
        />
        <DefaultGoalField
          field="readingGoalId"
          id="s-reading-goal"
          label="Meta por defecto para libros"
          hint="Los libros nuevos suman a esta meta cuando los terminas, como «Leer 24 libros»."
        />
      </Card>
    </section>
  )
}

function DefaultGoalField({ field, id, label, hint }: { field: 'contentGoalId' | 'readingGoalId'; id: string; label: string; hint: string }) {
  const settings = useSettings()
  const update = useUpdateSettings()
  const [error, setError] = useState<string>()
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <GoalPicker
        id={id}
        value={settings.data?.[field] ?? ''}
        disabled={settings.isPending || update.isPending}
        invalid={!!error}
        onChange={(goalId) => {
          setError(undefined)
          update.mutate(
            { [field]: goalId || null },
            {
              onSuccess: () => toast.success(goalId ? 'Meta por defecto guardada' : 'Sin meta por defecto'),
              onError: (e) => {
                const fe = fieldErrors(e)
                if (fe) setError(fe[field] ?? Object.values(fe)[0])
              },
            },
          )
        }}
      />
    </Field>
  )
}

// ── Areas ────────────────────────────────────────────────────────────────

function AreasSection() {
  const areas = useAreas()
  const dash = useDashboard()
  const update = useUpdateArea()
  const [editing, setEditing] = useState<Area | 'new' | null>(null)
  const counts = new Map(dash.data?.areas.map((s) => [s.area.id, s.goalCount]))
  const list = areas.data ?? []

  const move = async (i: number, dir: -1 | 1) => {
    const a = list[i]
    const b = list[i + dir]
    if (!a || !b) return
    try {
      await update.mutateAsync({ id: a.id, patch: { order: b.order } })
      await update.mutateAsync({ id: b.id, patch: { order: a.order } })
    } catch {
      /* toasted by the hook */
    }
  }

  return (
    <section>
      <SectionTitle
        action={
          <Button size="sm" variant="soft" onClick={() => setEditing('new')}>
            <Plus className="size-4" /> Añadir área
          </Button>
        }
      >
        Áreas
      </SectionTitle>
      <Card className="p-2">
        {areas.isPending ? (
          <LoadingState rows={3} className="p-2" />
        ) : list.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-muted">No hay áreas. Añade una para empezar a crear metas.</p>
        ) : (
          <ul>
            {list.map((a, i) => (
              <li key={a.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                <AreaBadge area={a} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-medium">{a.name}</div>
                  <div className="text-[12.5px] text-muted">
                    {counts.get(a.id) ?? 0} {counts.get(a.id) === 1 ? 'meta activa' : 'metas activas'}
                  </div>
                </div>
                <button type="button" aria-label={`Subir ${a.name}`} disabled={i === 0 || update.isPending} onClick={() => void move(i, -1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 disabled:opacity-30">
                  <ChevronUp className="size-4" />
                </button>
                <button type="button" aria-label={`Bajar ${a.name}`} disabled={i === list.length - 1 || update.isPending} onClick={() => void move(i, 1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 disabled:opacity-30">
                  <ChevronDown className="size-4" />
                </button>
                <button type="button" aria-label={`Editar ${a.name}`} onClick={() => setEditing(a)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
                  <Pencil className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && <AreaSheet area={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

const SWATCHES = ['#F2A7BE', '#E77FA3', '#D9577E', '#C77DA8', '#A57BC8', '#8E9BE0', '#F4B183', '#F0C36B', '#86C2A0', '#B795A6']
const EMOJIS = ['🎯', '💪', '🏃‍♀️', '🧘‍♀️', '💼', '💰', '📚', '🎨', '💗', '👯‍♀️', '🏡', '✈️', '🎉', '🌷', '🧠', '🎵']

function AreaSheet({ area, onClose }: { area?: Area; onClose: () => void }) {
  const create = useCreateArea()
  const update = useUpdateArea()
  const del = useDeleteArea()
  const [name, setName] = useState(area?.name ?? '')
  const [emoji, setEmoji] = useState(area?.emoji ?? '🎯')
  const [color, setColor] = useState(area?.color ?? SWATCHES[0]!)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      if (area) await update.mutateAsync({ id: area.id, patch: { name, emoji, color } })
      else await create.mutateAsync({ name, emoji, color })
      onClose()
    } catch (err) {
      const fe = fieldErrors(err)
      if (fe) setErrors(fe)
    }
  }

  async function remove() {
    setConfirmDelete(false)
    try {
      await del.mutateAsync(area!.id)
      onClose()
    } catch (err) {
      // CONFLICT is toasted by the hook; also keep it visible in the sheet.
      setErrors({ _form: errorMessage(err) })
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={area ? 'Editar área' : 'Nueva área'}
      footer={
        <div className="flex gap-2">
          {area && (
            <Button type="button" variant="danger" size="lg" onClick={() => setConfirmDelete(true)} disabled={del.isPending}>
              <Trash className="size-4" />
              <span className="sr-only sm:not-sr-only">Borrar</span>
            </Button>
          )}
          <Button type="submit" form="area-form" size="lg" className="flex-1" disabled={create.isPending || update.isPending}>
            {area ? 'Guardar' : 'Añadir área'}
          </Button>
        </div>
      }
    >
      <form id="area-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <div style={areaStyle({ color })} className="area-tint flex items-center gap-3 rounded-3xl p-4 [--tint-strength:30%]">
          <Emoji className="text-[28px]">{emoji || '🎯'}</Emoji>
          <span className="text-[17px] font-semibold">{name || 'Nombre del área'}</span>
        </div>
        <Field label="Nombre" htmlFor="a-name" error={errors.name}>
          <Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Salud" aria-invalid={!!errors.name} autoComplete="off" />
        </Field>
        <Field label="Emoji" htmlFor="a-emoji" error={errors.emoji} hint="Elige uno o escribe el tuyo.">
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Usar ${e}`}
                aria-pressed={emoji === e}
                onClick={() => setEmoji(e)}
                className={cn('grid size-10 place-items-center rounded-xl text-[20px] transition', emoji === e ? 'bg-ink/10 ring-2 ring-foreground' : 'bg-surface-2 hover:bg-surface')}
              >
                <span className="emoji">{e}</span>
              </button>
            ))}
            <Input id="a-emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="h-10 w-16 rounded-xl px-2 text-center" aria-label="Emoji personalizado" />
          </div>
        </Field>
        <Field label="Color" htmlFor="a-color" error={errors.color}>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={color.toLowerCase() === c.toLowerCase()}
                onClick={() => setColor(c)}
                className={cn('size-9 rounded-full ring-offset-2 ring-offset-background transition', color.toLowerCase() === c.toLowerCase() && 'ring-2 ring-foreground')}
                style={{ background: c }}
              />
            ))}
            <input id="a-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-9 cursor-pointer rounded-full border border-border bg-transparent p-0.5" aria-label="Color personalizado" />
          </div>
        </Field>
        <FieldError>{errors._form}</FieldError>
      </form>
      {area && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`¿Borrar «${area.name}»?`}
          description="Solo se pueden borrar áreas vacías. Antes mueve o borra sus metas (también las archivadas)."
          confirmLabel="Borrar"
          destructive
          onConfirm={() => void remove()}
        />
      )}
    </Sheet>
  )
}

// ── Backup ───────────────────────────────────────────────────────────────

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function BackupSection() {
  const sharing = useSharing()?.phase === 'sharing'
  const qc = useQueryClient()
  const importer = useImportData()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ name: string; text: string } | null>(null)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [confirmReset, setConfirmReset] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)

  async function exportNow() {
    setExporting(true)
    try {
      const file = await api.exportData()
      download(`goals-2027-backup-${today()}.json`, JSON.stringify(file, null, 2))
      toast.success('Copia descargada')
    } catch (e) {
      toastError(e)
    } finally {
      setExporting(false)
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return
    setImportError(null)
    setPending({ name: f.name, text: await f.text() })
    if (fileRef.current) fileRef.current.value = ''
  }

  async function runImport() {
    if (!pending) return
    try {
      await importer.mutateAsync({ file: pending.text, mode })
      setPending(null)
    } catch (e) {
      setImportError(errorMessage(e))
    }
  }

  /** There is no resetAll in the contract: replace everything with the starting areas and no goals. */
  async function reset() {
    const fresh: BackupFile = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      data: { areas: SEED_AREAS.map((a) => ({ ...a })), goals: [], entries: [] },
    }
    try {
      await api.importData(fresh, { mode: 'replace' })
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'init' })
      toast.success('Todo se ha reiniciado')
    } catch (e) {
      toastError(e)
    } finally {
      setConfirmReset(false)
    }
  }

  return (
    <section>
      <SectionTitle>Copia de seguridad</SectionTitle>
      <Card className="space-y-4">
        <p className="text-[14px] leading-relaxed text-muted">
          {sharing ? 'Tus metas, tu calendario y tus tareas' : 'Tus metas'} viven solo en este navegador. Si borras los datos del sitio, se pierden, así que descarga una copia de vez en cuando.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void exportNow()} disabled={exporting}>
            <Download className="size-4" /> Exportar copia
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> Importar…
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        <div className="pt-2">
          <Button variant="danger" onClick={() => setConfirmReset(true)} disabled={sharing}>
            <RotateCcw className="size-4" /> Empezar de cero
          </Button>
          {sharing && <p className="mt-2 text-[12.5px] leading-snug text-muted">Para empezar de cero, antes deja de compartir. Así no borras nada a la otra persona.</p>}
        </div>
      </Card>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title="Importar copia"
        description={pending?.name}
        confirmLabel={mode === 'replace' ? 'Reemplazar todo' : 'Combinar'}
        destructive={mode === 'replace'}
        busy={importer.isPending || (sharing && mode === 'replace')}
        onConfirm={() => void runImport()}
      >
        <div className="mt-4 space-y-2">
          <SegmentedControl<ImportMode>
            label="Modo de importación"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Combinar' },
              { value: 'replace', label: 'Reemplazar' },
            ]}
          />
          <p className="text-[13px] leading-relaxed text-muted">
            {sharing && mode === 'replace'
              ? 'No se puede reemplazar mientras compartes: borraría cosas a la otra persona. Combina la copia o deja de compartir antes.'
              : mode === 'merge'
              ? 'Añade lo que falta. Si una meta está en los dos lados, gana la que se cambió más recientemente.'
              : 'Primero borra todo lo de este dispositivo y luego restaura la copia.'}
          </p>
          <FieldError>{importError ?? undefined}</FieldError>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="¿Empezar de cero?"
        description="Se borrarán todas las metas, registros y áreas propias de este dispositivo, y volverán las áreas iniciales. Exporta una copia antes si crees que las vas a querer recuperar."
        confirmLabel="Borrar todo"
        destructive
        onConfirm={() => void reset()}
      />
    </section>
  )
}

// ── Storage ──────────────────────────────────────────────────────────────

function StorageSection() {
  const est = useStorageEstimate()
  const qc = useQueryClient()
  const [asking, setAsking] = useState(false)
  const d = est.data
  const usedPct = d?.usage != null && d.quota ? Math.min(100, (d.usage / d.quota) * 100) : null

  async function persist() {
    setAsking(true)
    try {
      const ok = await api.requestPersistentStorage()
      toast[ok ? 'success' : 'message'](ok ? 'Este navegador guardará tus datos' : 'El navegador no ha concedido el almacenamiento persistente')
      await qc.invalidateQueries({ queryKey: ['storage'] })
    } catch (e) {
      toastError(e)
    } finally {
      setAsking(false)
    }
  }

  return (
    <section>
      <SectionTitle>Almacenamiento</SectionTitle>
      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-soft">
            <HardDrive className="size-5 text-muted" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium tabular">
              {!d ? 'Comprobando…' : d.usage == null ? 'Este navegador no indica el uso' : `${formatBytes(d.usage)} usados`}
              {d?.quota != null && <span className="text-muted"> de {formatBytes(d.quota)}</span>}
            </div>
            <div className="text-[12.5px] text-muted">
              {d?.persisted == null ? 'No se sabe si es persistente' : d.persisted ? 'Persistente: el navegador no lo borrará' : 'Aún no es persistente'}
            </div>
          </div>
        </div>
        {usedPct != null && (
          <div className="h-1.5 rounded-full bg-track">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(1, usedPct)}%` }} />
          </div>
        )}
        {d && d.persisted === false && (
          <Button variant="soft" size="sm" onClick={() => void persist()} disabled={asking}>
            Conservar mis datos en este dispositivo
          </Button>
        )}
      </Card>
    </section>
  )
}
