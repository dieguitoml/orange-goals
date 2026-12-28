/** TanStack Query bindings over the backend adapter. Screens import from here. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  AreaInput,
  AreaPatch,
  BookInput,
  BookPatch,
  BookStatus,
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
  PlanInput,
  PlanPatch,
  PlanType,
  SettingsPatch,
  MovementInput,
  MovementPatch,
  ResearchInput,
  ResearchPatch,
  TaskInput,
  TaskPatch,
} from '@backend'
import { isDataError } from '@backend'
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
  plans: (start: LocalDate, end: LocalDate) => ['plans', start, end] as const,
  today: ['today'] as const,
  books: ['books'] as const,
  book: (id: string) => ['books', id] as const,
  mandala: ['mandala'] as const,
  content: ['content'] as const,
  contentItem: (id: string) => ['content', id] as const,
  topics: ['contentTopics'] as const,
  inbox: ['inbox'] as const,
  research: ['research'] as const,
  movements: ['movements'] as const,
  settings: ['settings'] as const,
  storage: ['storage'] as const,
  demo: ['demo'] as const,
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
export const usePlans = (start: LocalDate, end: LocalDate) =>
  useQuery({ queryKey: qk.plans(start, end), queryFn: () => api.listPlans(start, end), placeholderData: (prev) => prev })
export const useToday = () => useQuery({ queryKey: qk.today, queryFn: () => api.getToday() })
export const useBooks = () => useQuery({ queryKey: qk.books, queryFn: () => api.listBooks() })
export const useBook = (id: string | undefined) =>
  useQuery({ queryKey: qk.book(id ?? ''), queryFn: () => api.getBook(id!), enabled: !!id, retry: false })
export const useMandala = () => useQuery({ queryKey: qk.mandala, queryFn: () => api.getMandala() })
export const useContent = () => useQuery({ queryKey: qk.content, queryFn: () => api.listContent() })
export const useContentItem = (id: string | undefined) =>
  useQuery({ queryKey: qk.contentItem(id ?? ''), queryFn: () => api.getContent(id!), enabled: !!id, retry: false })
export const useContentTopics = () => useQuery({ queryKey: qk.topics, queryFn: () => api.listContentTopics() })
export const useResearch = () => useQuery({ queryKey: qk.research, queryFn: () => api.listResearch() })
export const useMovements = () => useQuery({ queryKey: qk.movements, queryFn: () => api.listMovements() })
export const useInbox = () => useQuery({ queryKey: qk.inbox, queryFn: () => api.listInbox() })
export const useSettings = () => useQuery({ queryKey: qk.settings, queryFn: () => api.getSettings() })
export const useStorageEstimate = () => useQuery({ queryKey: qk.storage, queryFn: () => api.getStorageEstimate() })
/** Whether the example data from the first start is still in the app. */
export const useDemoStatus = () => useQuery({ queryKey: qk.demo, queryFn: () => api.getDemoStatus() })

// ── Mutations ────────────────────────────────────────────────────────────
/**
 * Every write can change summaries everywhere (dashboard, area %, trend), and the data set is tiny,
 * so refresh everything except the one-time init.
 */
function useWrite<A, R>(
  fn: (args: A) => Promise<R>,
  opts: { success?: string | ((r: R) => string); silentValidation?: boolean; conflictMessage?: string } = {},
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(r) : opts.success)
    },
    onError: (e) => {
      // VALIDATION errors are shown inline by the form; everything else is a toast.
      if (opts.silentValidation && fieldErrors(e)) return
      if (opts.conflictMessage && isDataError(e) && e.code === 'CONFLICT') return void toast.error(opts.conflictMessage)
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
    { success: 'Meta creada ✿', silentValidation: true },
  )
export const useUpdateGoal = () =>
  useWrite(({ id, patch }: { id: string; patch: GoalPatch }) => api.updateGoal(id, patch), { silentValidation: true })
export const useArchiveGoal = () => useWrite((id: string) => api.archiveGoal(id), { success: 'Meta archivada' })
export const useDeleteGoal = () => useWrite((id: string) => api.deleteGoal(id), { success: 'Meta borrada' })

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
export const useClearMandala = () => useWrite(() => api.clearMandala(), { success: 'Mandala borrado' })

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
export const useDeleteContent = () => useWrite((id: string) => api.deleteContent(id), { success: 'Tarjeta borrada' })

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

export const useCreatePlan = () =>
  useWrite(
    async (input: PlanInput) => {
      const plan = await api.createPlan(input)
      void askPersistence()
      return plan
    },
    { silentValidation: true },
  )
export const useUpdatePlan = () =>
  useWrite(({ id, patch }: { id: string; patch: PlanPatch }) => api.updatePlan(id, patch), { silentValidation: true })
export const useDeletePlan = () => useWrite((id: string) => api.deletePlan(id), { success: 'Plan borrado' })
export const useTogglePlanDone = () =>
  useWrite(({ planId, date }: { planId: string; date: LocalDate }) => api.togglePlanDone(planId, date))
export const useSetPlanSkipped = () =>
  useWrite(({ planId, date, skipped }: { planId: string; date: LocalDate; skipped: boolean }) => api.setPlanSkipped(planId, date, skipped))

export const useCreateResearch = () =>
  useWrite(
    async (input: ResearchInput) => {
      const item = await api.createResearch(input)
      void askPersistence()
      return item
    },
    { silentValidation: true },
  )
export const useUpdateResearch = () =>
  useWrite(({ id, patch }: { id: string; patch: ResearchPatch }) => api.updateResearch(id, patch), { silentValidation: true })
export const useDeleteResearch = () => useWrite((id: string) => api.deleteResearch(id), { success: 'Investigación borrada' })

export const useCreateMovement = () =>
  useWrite(
    async (input: MovementInput) => {
      const item = await api.createMovement(input)
      void askPersistence()
      return item
    },
    { silentValidation: true },
  )
export const useUpdateMovement = () =>
  useWrite(({ id, patch }: { id: string; patch: MovementPatch }) => api.updateMovement(id, patch), { silentValidation: true })
export const useDeleteMovement = () => useWrite((id: string) => api.deleteMovement(id), { success: 'Movimiento borrado' })

export const useCreateTask = () =>
  useWrite(
    async (input: TaskInput) => {
      const task = await api.createTask(input)
      void askPersistence()
      return task
    },
    { silentValidation: true },
  )
export const useUpdateTask = () => useWrite(({ id, patch }: { id: string; patch: TaskPatch }) => api.updateTask(id, patch), { silentValidation: true })
export const useToggleTask = () => useWrite(({ id, date }: { id: string; date: LocalDate }) => api.toggleTask(id, date))
export const useDeleteTask = () => useWrite((id: string) => api.deleteTask(id))

export const useSetPriority = () =>
  useWrite(({ date, slot, text }: { date: LocalDate; slot: number; text: string | null }) => api.setPriority(date, slot, text), { silentValidation: true })
export const useTogglePriority = () => useWrite(({ date, slot }: { date: LocalDate; slot: number }) => api.togglePriority(date, slot))
export const useInboxToPlan = () =>
  useWrite(({ id, input }: { id: string; input: { date: LocalDate; time?: string; type?: PlanType } }) => api.inboxToPlan(id, input), { silentValidation: true })
export const useInboxToPriority = () =>
  useWrite(({ id, date }: { id: string; date: LocalDate }) => api.inboxToPriority(id, date), {
    silentValidation: true,
    conflictMessage: 'Hoy ya tienes 3 prioridades',
  })

export const useCreateBook = () =>
  useWrite(
    async (input: BookInput) => {
      const book = await api.createBook(input)
      void askPersistence()
      return book
    },
    { silentValidation: true },
  )
export const useUpdateBook = () =>
  useWrite(({ id, patch }: { id: string; patch: BookPatch }) => api.updateBook(id, patch), { silentValidation: true })
export const useSetBookStatus = () =>
  useWrite(({ id, status, date }: { id: string; status: BookStatus; date?: LocalDate }) => api.setBookStatus(id, status, date ? { date } : undefined), {
    silentValidation: true,
  })
export const useDeleteBook = () => useWrite((id: string) => api.deleteBook(id), { success: 'Libro borrado' })

export const useUpdateSettings = () => useWrite((patch: SettingsPatch) => api.updateSettings(patch), { silentValidation: true })

export const useCreateArea = () => useWrite((input: AreaInput) => api.createArea(input), { success: 'Área añadida', silentValidation: true })
export const useUpdateArea = () =>
  useWrite(({ id, patch }: { id: string; patch: AreaPatch }) => api.updateArea(id, patch), { silentValidation: true })
export const useDeleteArea = () => useWrite((id: string) => api.deleteArea(id), { success: 'Área borrada' })

/** Removes the example data (the user's own records stay), then refreshes every screen. */
export const useClearDemoData = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.clearDemoData(),
    onSuccess: () => toast.success('Datos de ejemplo borrados. Ahora todo es tuyo ✿'),
    onError: (e) => toastError(e),
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'init' }),
  })
}

export const useImportData = () =>
  useWrite(({ file, mode }: { file: unknown; mode: ImportMode }) => api.importData(file, { mode }), {
    success: (r) => `Importadas ${r.goals.imported} metas y ${r.entries.imported} registros`,
  })
