import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ChevronDown, ChevronUp, Download, HardDrive, Monitor, Moon, Pencil, Plus, RotateCcw, Sun, Trash, Upload } from 'lucide-react'
import { APP_VERSION, BACKUP_FORMAT, BACKUP_SCHEMA_VERSION, SEED_AREAS, today, type Area, type BackupFile, type ImportMode } from '@backend'
import { api, usingMock } from '@/services/backend'
import { useAreas, useCreateArea, useDashboard, useDeleteArea, useImportData, useSettings, useStorageEstimate, useUpdateArea, useUpdateSettings } from '@/services/queries'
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
  return (
    <div className="animate-fade-up space-y-8">
      <PageHeader back title="Settings" />
      <Appearance />
      <AreasSection />
      <ContentSection />
      <BackupSection />
      <StorageSection />
      <p className="pb-4 text-center text-[12px] text-muted">
        Goals 2027 · v{APP_VERSION} · {usingMock ? 'demo data (in memory, resets on reload)' : 'stored only on this device'}
      </p>
    </div>
  )
}

function Appearance() {
  const theme = useThemePreference()
  return (
    <section>
      <SectionTitle>Appearance</SectionTitle>
      <SegmentedControl<ThemePreference>
        label="Theme"
        value={theme}
        onChange={setThemePreference}
        options={[
          { value: 'system', label: 'System', icon: <Monitor className="size-4" /> },
          { value: 'light', label: 'Light', icon: <Sun className="size-4" /> },
          { value: 'dark', label: 'Dark', icon: <Moon className="size-4" /> },
        ]}
      />
    </section>
  )
}

// ── Content ──────────────────────────────────────────────────────────────

function ContentSection() {
  return (
    <section>
      <SectionTitle>Content &amp; books</SectionTitle>
      <Card className="space-y-5">
        <DefaultGoalField
          field="contentGoalId"
          id="s-content-goal"
          label="Default goal for posts"
          hint="New content cards count toward this goal when posted. Pick a habit or a goal that adds up."
        />
        <DefaultGoalField
          field="readingGoalId"
          id="s-reading-goal"
          label="Default goal for books"
          hint="New books count toward this goal when you finish them, like “Read 24 books”."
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
              onSuccess: () => toast.success(goalId ? 'Default goal saved' : 'No default goal'),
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
            <Plus className="size-4" /> Add area
          </Button>
        }
      >
        Areas
      </SectionTitle>
      <Card className="p-2">
        {areas.isPending ? (
          <LoadingState rows={3} className="p-2" />
        ) : list.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-muted">No areas. Add one to start creating goals.</p>
        ) : (
          <ul>
            {list.map((a, i) => (
              <li key={a.id} className="flex items-center gap-3 rounded-2xl px-2 py-2">
                <AreaBadge area={a} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-medium">{a.name}</div>
                  <div className="text-[12.5px] text-muted">
                    {counts.get(a.id) ?? 0} active goal{counts.get(a.id) === 1 ? '' : 's'}
                  </div>
                </div>
                <button type="button" aria-label={`Move ${a.name} up`} disabled={i === 0 || update.isPending} onClick={() => void move(i, -1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 disabled:opacity-30">
                  <ChevronUp className="size-4" />
                </button>
                <button type="button" aria-label={`Move ${a.name} down`} disabled={i === list.length - 1 || update.isPending} onClick={() => void move(i, 1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-2 disabled:opacity-30">
                  <ChevronDown className="size-4" />
                </button>
                <button type="button" aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground">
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

const SWATCHES = ['#F07F2E', '#E0A526', '#4C9F70', '#7FA36B', '#4F7CAC', '#5AA9C9', '#8E6BBF', '#D9576C', '#C77DA8', '#8A8478']
const EMOJIS = ['🎯', '💪', '🏃‍♀️', '🧘', '💼', '💰', '📚', '🎨', '❤️', '👨‍👩‍👧', '🏡', '✈️', '🎉', '🌱', '🧠', '🎵']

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
      title={area ? 'Edit area' : 'New area'}
      footer={
        <div className="flex gap-2">
          {area && (
            <Button type="button" variant="danger" size="lg" onClick={() => setConfirmDelete(true)} disabled={del.isPending}>
              <Trash className="size-4" />
              <span className="sr-only sm:not-sr-only">Delete</span>
            </Button>
          )}
          <Button type="submit" form="area-form" size="lg" className="flex-1" disabled={create.isPending || update.isPending}>
            {area ? 'Save' : 'Add area'}
          </Button>
        </div>
      }
    >
      <form id="area-form" onSubmit={submit} className="flex flex-col gap-5 pt-2" noValidate>
        <div style={areaStyle({ color })} className="area-tint flex items-center gap-3 rounded-3xl p-4 [--tint-strength:30%]">
          <Emoji className="text-[28px]">{emoji || '🎯'}</Emoji>
          <span className="text-[17px] font-semibold">{name || 'Area name'}</span>
        </div>
        <Field label="Name" htmlFor="a-name" error={errors.name}>
          <Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Health" aria-invalid={!!errors.name} autoComplete="off" />
        </Field>
        <Field label="Emoji" htmlFor="a-emoji" error={errors.emoji} hint="Pick one or type your own.">
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Use ${e}`}
                aria-pressed={emoji === e}
                onClick={() => setEmoji(e)}
                className={cn('grid size-10 place-items-center rounded-xl text-[20px] transition', emoji === e ? 'bg-ink/10 ring-2 ring-foreground' : 'bg-surface-2 hover:bg-surface')}
              >
                <span className="emoji">{e}</span>
              </button>
            ))}
            <Input id="a-emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="h-10 w-16 rounded-xl px-2 text-center" aria-label="Custom emoji" />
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
            <input id="a-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-9 cursor-pointer rounded-full border border-border bg-transparent p-0.5" aria-label="Custom color" />
          </div>
        </Field>
        <FieldError>{errors._form}</FieldError>
      </form>
      {area && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={`Delete “${area.name}”?`}
          description="Only empty areas can be deleted. Move or delete its goals (archived ones included) first."
          confirmLabel="Delete"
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
      toast.success('Backup downloaded')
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
      toast.success('Everything was reset')
    } catch (e) {
      toastError(e)
    } finally {
      setConfirmReset(false)
    }
  }

  return (
    <section>
      <SectionTitle>Backup</SectionTitle>
      <Card className="space-y-4">
        <p className="text-[14px] leading-relaxed text-muted">
          Your goals live only in this browser. Clearing site data deletes them, so download a backup now and then.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void exportNow()} disabled={exporting}>
            <Download className="size-4" /> Export backup
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> Import…
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        <div className="border-t border-border/70 pt-4">
          <Button variant="danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw className="size-4" /> Reset everything
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title="Import backup"
        description={pending?.name}
        confirmLabel={mode === 'replace' ? 'Replace all' : 'Merge'}
        destructive={mode === 'replace'}
        busy={importer.isPending}
        onConfirm={() => void runImport()}
      >
        <div className="mt-4 space-y-2">
          <SegmentedControl<ImportMode>
            label="Import mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Merge' },
              { value: 'replace', label: 'Replace' },
            ]}
          />
          <p className="text-[13px] leading-relaxed text-muted">
            {mode === 'merge'
              ? 'Adds what’s missing. When a goal exists on both sides, the most recently updated one wins.'
              : 'Deletes everything on this device first, then restores the backup.'}
          </p>
          <FieldError>{importError ?? undefined}</FieldError>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset everything?"
        description="All goals, logs and custom areas on this device will be deleted, and the starting areas restored. Export a backup first if you might want them back."
        confirmLabel="Reset"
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
      toast[ok ? 'success' : 'message'](ok ? 'This browser will keep your data' : 'The browser didn’t grant persistent storage')
      await qc.invalidateQueries({ queryKey: ['storage'] })
    } catch (e) {
      toastError(e)
    } finally {
      setAsking(false)
    }
  }

  return (
    <section>
      <SectionTitle>Storage</SectionTitle>
      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-2xl bg-surface-2">
            <HardDrive className="size-5 text-muted" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium tabular">
              {!d ? 'Checking…' : d.usage == null ? 'Usage not available in this browser' : `${formatBytes(d.usage)} used`}
              {d?.quota != null && <span className="text-muted"> of {formatBytes(d.quota)}</span>}
            </div>
            <div className="text-[12.5px] text-muted">
              {d?.persisted == null ? 'Persistence unknown' : d.persisted ? 'Persistent: the browser won’t evict it' : 'Not persistent yet'}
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
            Keep my data on this device
          </Button>
        )}
      </Card>
    </section>
  )
}
