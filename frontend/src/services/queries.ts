/** TanStack Query bindings over the backend adapter. Screens import from here. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  AreaInput,
  AreaPatch,
  ContentInput,
  ContentPatch,
  ContentStage,
  EntryInput,
  EntryPatch,
  GoalInput,
  GoalPatch,
  GoalStatus,
  ImportMode,
  LocalDate,
  MandalaPatch,
  MandalaPillarPatch,
  MilestoneInput,
  MilestonePatch,
  MoveContentOptions,
  SettingsPatch,
} from '@backend'
import { api } from './backend'
import { fieldErrors, toastError } from '@/lib/errors'

export const qk = {
  init: ['init'] as const,
  dashboard: ['dashboard'] as const,
  areas: ['areas'] as const,
  area: (id: string) => ['area', id] as const,
  goals: (areaId?: string, status?: GoalStatus) => ['goals', areaId ?? 'all', status ?? 'any'] as const,
  goal: (id: string) => ['goal', id] as const,
  progress: (id: string) => ['progress', id] as const,
  trend: (id: string) => ['trend', id] as const,
  entries: (id: string) => ['entries', id] as const,
  entriesRange: (id: string, from: LocalDate, to: LocalDate) => ['entries', id, from, to] as const,
  plan: (id: string) => ['plan', id] as const,
  mandala: ['mandala'] as const,
  content: ['content'] as const,
  contentItem: (id: string) => ['content', id] as const,
  topics: ['contentTopics'] as const,
  inbox: ['inbox'] as const,
  settings: ['settings'] as const,
  storage: ['storage'] as const,
}

// ── Queries ──────────────────────────────────────────────────────────────
export const useInitialize = () =>
  useQuery({ queryKey: qk.init, queryFn: () => api.initializeApp(), staleTime: Infinity, retry: false })

export const useDashboard = () => useQuery({ queryKey: qk.dashboard, queryFn: () => api.getDashboard() })
export const useAreas = () => useQuery({ queryKey: qk.areas, queryFn: () => api.listAreas() })
export const useAreaSummary = (id: string) => useQuery({ queryKey: qk.area(id), queryFn: () => api.getAreaSummary(id) })
export const useGoals = (areaId?: string, status?: GoalStatus) =>
  useQuery({ queryKey: qk.goals(areaId, status), queryFn: () => api.listGoals({ areaId, status }) })
export const useGoal = (id: string) => useQuery({ queryKey: qk.goal(id), queryFn: () => api.getGoal(id), retry: false })
export const useGoalProgress = (id: string) => useQuery({ queryKey: qk.progress(id), queryFn: () => api.getGoalProgress(id), retry: false })
export const useGoalTrend = (id: string) => useQuery({ queryKey: qk.trend(id), queryFn: () => api.getGoalTrend(id), retry: false })
export const useEntries = (id: string, enabled = true) =>
  useQuery({ queryKey: qk.entries(id), queryFn: () => api.listEntries(id), enabled })
/** Entries in [from, to]: for habits, which days are checked in (and by what). */
export const useEntriesRange = (id: string, from: LocalDate, to: LocalDate) =>
  useQuery({ queryKey: qk.entriesRange(id, from, to), queryFn: () => api.listEntries(id, { from, to }) })
export const usePlan = (id: string | undefined) =>
  useQuery({ queryKey: qk.plan(id ?? ''), queryFn: () => api.getPlan(id!), enabled: !!id, retry: false })
export const useMandala = () => useQuery({ queryKey: qk.mandala, queryFn: () => api.getMandala() })
export const useContent = () => useQuery({ queryKey: qk.content, queryFn: () => api.listContent() })
export const useContentItem = (id: string | undefined) =>
  useQuery({ queryKey: qk.contentItem(id ?? ''), queryFn: () => api.getContent(id!), enabled: !!id, retry: false })
export const useContentTopics = () => useQuery({ queryKey: qk.topics, queryFn: () => api.listContentTopics() })
export const useInbox = () => useQuery({ queryKey: qk.inbox, queryFn: () => api.listInbox() })
export const useSettings = () => useQuery({ queryKey: qk.settings, queryFn: () => api.getSettings() })
export const useStorageEstimate = () => useQuery({ queryKey: qk.storage, queryFn: () => api.getStorageEstimate() })

// ── Mutations ────────────────────────────────────────────────────────────
/**
 * Every write can change summaries everywhere (dashboard, area %, trend), and the data set is tiny,
 * so refresh everything except the one-time init.
 */
function useWrite<A, R>(fn: (args: A) => Promise<R>, opts: { success?: string | ((r: R) => string); silentValidation?: boolean } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(r) : opts.success)
    },
    onError: (e) => {
      // VALIDATION errors are shown inline by the form; everything else is a toast.
      if (opts.silentValidation && fieldErrors(e)) return
      toastError(e)
    },
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'init' }),
  })
}

let persistenceAsked = false
/** Asks the browser for durable storage once, after the user has created something. */
async function askPersistence() {
  if (persistenceAsked) return
  persistenceAsked = true
  try {
    await api.requestPersistentStorage()
  } catch {
    /* best effort */
  }
}

export const useCreateGoal = () =>
  useWrite(
    async (input: GoalInput) => {
      const goal = await api.createGoal(input)
      void askPersistence()
      return goal
    },
    { success: 'Goal created', silentValidation: true },
  )
export const useUpdateGoal = () =>
  useWrite(({ id, patch }: { id: string; patch: GoalPatch }) => api.updateGoal(id, patch), { silentValidation: true })
export const useArchiveGoal = () => useWrite((id: string) => api.archiveGoal(id), { success: 'Goal archived' })
export const useDeleteGoal = () => useWrite((id: string) => api.deleteGoal(id), { success: 'Goal deleted' })

export const useLogProgress = () =>
  useWrite(({ goalId, input }: { goalId: string; input: EntryInput }) => api.logProgress(goalId, input), { silentValidation: true })
export const useUpdateEntry = () =>
  useWrite(({ id, patch }: { id: string; patch: EntryPatch }) => api.updateEntry(id, patch), { silentValidation: true })
export const useDeleteEntry = () => useWrite((id: string) => api.deleteEntry(id))

export const useCheckIn = () => useWrite(({ goalId, date }: { goalId: string; date?: LocalDate }) => api.checkIn(goalId, date))
export const useUndoCheckIn = () => useWrite(({ goalId, date }: { goalId: string; date: LocalDate }) => api.undoCheckIn(goalId, date))

export const useAddMilestone = () =>
  useWrite(({ goalId, input }: { goalId: string; input: MilestoneInput }) => api.addMilestone(goalId, input), { silentValidation: true })
export const useUpdateMilestone = () =>
  useWrite(({ goalId, id, patch }: { goalId: string; id: string; patch: MilestonePatch }) => api.updateMilestone(goalId, id, patch), {
    silentValidation: true,
  })
export const useToggleMilestone = () => useWrite(({ goalId, id }: { goalId: string; id: string }) => api.toggleMilestone(goalId, id))
export const useReorderMilestones = () =>
  useWrite(({ goalId, ids }: { goalId: string; ids: string[] }) => api.reorderMilestones(goalId, ids))
export const useRemoveMilestone = () => useWrite(({ goalId, id }: { goalId: string; id: string }) => api.removeMilestone(goalId, id))

export const useUpdateMandala = () =>
  useWrite(async (patch: MandalaPatch) => {
    const mandala = await api.updateMandala(patch)
    void askPersistence()
    return mandala
  })
export const useUpdateMandalaPillar = () =>
  useWrite(({ index, patch }: { index: number; patch: MandalaPillarPatch }) => api.updateMandalaPillar(index, patch))
export const useClearMandala = () => useWrite(() => api.clearMandala(), { success: 'Mandala chart deleted' })

export const useCreateContent = () =>
  useWrite(
    async (input: ContentInput) => {
      const item = await api.createContent(input)
      void askPersistence()
      return item
    },
    { silentValidation: true },
  )
export const useUpdateContent = () =>
  useWrite(({ id, patch }: { id: string; patch: ContentPatch }) => api.updateContent(id, patch), { silentValidation: true })
export const useMoveContent = () =>
  useWrite(({ id, stage, options }: { id: string; stage: ContentStage; options?: MoveContentOptions }) => api.moveContent(id, stage, options))
export const useDeleteContent = () => useWrite((id: string) => api.deleteContent(id), { success: 'Card deleted' })

export const useCaptureThought = () =>
  useWrite(
    async (text: string) => {
      const item = await api.captureThought(text)
      void askPersistence()
      return item
    },
    { silentValidation: true },
  )
export const useDeleteInboxItem = () => useWrite((id: string) => api.deleteInboxItem(id))
export const useInboxToContent = () =>
  useWrite(({ id, input }: { id: string; input?: Omit<ContentInput, 'title' | 'stage'> }) => api.inboxToContent(id, input), { silentValidation: true })

export const useUpdateSettings = () => useWrite((patch: SettingsPatch) => api.updateSettings(patch), { silentValidation: true })

export const useCreateArea = () => useWrite((input: AreaInput) => api.createArea(input), { success: 'Area added', silentValidation: true })
export const useUpdateArea = () =>
  useWrite(({ id, patch }: { id: string; patch: AreaPatch }) => api.updateArea(id, patch), { silentValidation: true })
export const useDeleteArea = () => useWrite((id: string) => api.deleteArea(id), { success: 'Area deleted' })

export const useImportData = () =>
  useWrite(({ file, mode }: { file: unknown; mode: ImportMode }) => api.importData(file, { mode }), {
    success: (r) => `Imported ${r.goals.imported} goals, ${r.entries.imported} entries`,
  })
