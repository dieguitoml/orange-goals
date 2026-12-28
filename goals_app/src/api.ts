import type {
  AppSettings,
  Book,
  BookFilter,
  BookInput,
  BookPatch,
  BookStatus,
  DailyPriorities,
  Task,
  TaskInput,
  TaskPatch,
  Movement,
  MovementInput,
  MovementPatch,
  Research,
  ResearchInput,
  ResearchPatch,
  Plan,
  PlanInput,
  PlanOccurrence,
  PlanPatch,
  PlanType,
  Today,
  Area,
  ContentFilter,
  ContentInput,
  ContentItem,
  ContentPatch,
  ContentStage,
  InboxItem,
  MoveContentOptions,
  SettingsPatch,
  AreaInput,
  AreaPatch,
  AreaSummary,
  BackupFile,
  Dashboard,
  EntryInput,
  EntryPatch,
  EntryRange,
  Goal,
  GoalFilter,
  GoalInput,
  GoalPatch,
  GoalProgress,
  ImportMode,
  ImportResult,
  LocalDate,
  Mandala,
  MandalaPatch,
  MandalaPillarPatch,
  MilestoneGoal,
  MilestoneInput,
  MilestonePatch,
  ProgressEntry,
  TrendPoint,
} from './core/types';

export interface InitializeResult {
  /** Areas created by this call: 6 on the very first start, 0 afterwards. */
  seededAreas: number;
  /** True when this call filled an empty app with the Spanish example data (see getDemoStatus). */
  demoLoaded: boolean;
}

export interface DemoStatus {
  /** The example data is in the app and can be removed with clearDemoData(). */
  active: boolean;
}

export interface ClearDemoResult {
  /** Records removed: goals, entries, cards, inbox items, plans, books and priorities. */
  removed: number;
}

export interface StorageEstimate {
  usage: number | null;
  quota: number | null;
  persisted: boolean | null;
}

/**
 * The whole backend. Implemented by `backend` (IndexedDB) and `createMemoryBackend()` (mock).
 * Every function rejects with a `DataError`. See docs/SERVICE_API.md.
 */
export interface GoalsBackend {
  initializeApp(): Promise<InitializeResult>;
  requestPersistentStorage(): Promise<boolean>;
  getStorageEstimate(): Promise<StorageEstimate>;

  /** Whether the example data loaded on first start is still there. */
  getDemoStatus(): Promise<DemoStatus>;
  /**
   * Removes every example record and anything attached to it (entries on example goals, check-ins
   * from example plans…). What the user created stays; links to removed goals are dropped.
   * The example data never comes back after this.
   */
  clearDemoData(): Promise<ClearDemoResult>;

  listAreas(): Promise<Area[]>;
  createArea(input: AreaInput): Promise<Area>;
  updateArea(id: string, patch: AreaPatch): Promise<Area>;
  deleteArea(id: string): Promise<void>;

  listGoals(filter?: GoalFilter): Promise<Goal[]>;
  getGoal(id: string): Promise<Goal>;
  createGoal(input: GoalInput): Promise<Goal>;
  updateGoal(id: string, patch: GoalPatch): Promise<Goal>;
  archiveGoal(id: string): Promise<Goal>;
  deleteGoal(id: string): Promise<void>;

  logProgress(goalId: string, input: EntryInput): Promise<ProgressEntry>;
  updateEntry(entryId: string, patch: EntryPatch): Promise<ProgressEntry>;
  deleteEntry(entryId: string): Promise<void>;
  listEntries(goalId: string, range?: EntryRange): Promise<ProgressEntry[]>;

  /** Habit check-in for `date` (default today; never future). CONFLICT if that day is already checked in. */
  checkIn(goalId: string, date?: LocalDate): Promise<ProgressEntry>;
  /** NOT_FOUND if not checked in that day; CONFLICT if a linked card/plan did it (undo it there). */
  undoCheckIn(goalId: string, date: LocalDate): Promise<void>;

  addMilestone(goalId: string, input: MilestoneInput): Promise<MilestoneGoal>;
  updateMilestone(goalId: string, milestoneId: string, patch: MilestonePatch): Promise<MilestoneGoal>;
  toggleMilestone(goalId: string, milestoneId: string): Promise<MilestoneGoal>;
  reorderMilestones(goalId: string, orderedIds: string[]): Promise<MilestoneGoal>;
  removeMilestone(goalId: string, milestoneId: string): Promise<MilestoneGoal>;

  getGoalProgress(goalId: string, date?: LocalDate): Promise<GoalProgress>;
  getAreaSummary(areaId: string, date?: LocalDate): Promise<AreaSummary>;
  getDashboard(date?: LocalDate): Promise<Dashboard>;
  getGoalTrend(goalId: string): Promise<TrendPoint[]>;

  /** `null` until something is written in it. */
  getMandala(): Promise<Mandala | null>;
  updateMandala(patch: MandalaPatch): Promise<Mandala>;
  /** `index` is 0–7. */
  updateMandalaPillar(index: number, patch: MandalaPillarPatch): Promise<Mandala>;
  clearMandala(): Promise<void>;

  // ---- Content board ----
  /** Board order: by stage, then position. */
  listContent(filter?: ContentFilter): Promise<ContentItem[]>;
  getContent(id: string): Promise<ContentItem>;
  /** Links to `settings.contentGoalId` unless `goalId` is given (`null` = none). */
  createContent(input: ContentInput): Promise<ContentItem>;
  /** Changing `goalId` or a posted card's `postedDate` moves its +1. */
  updateContent(id: string, patch: ContentPatch): Promise<ContentItem>;
  /** Into `posted`: +1 on the linked goal (dated `postedDate`, default today). Out of it: the +1 is removed. Same stage + index = reorder. */
  moveContent(id: string, stage: ContentStage, options?: MoveContentOptions): Promise<ContentItem>;
  /** Also removes its +1. */
  deleteContent(id: string): Promise<void>;
  /** Distinct topics in use, alphabetical, for suggestion chips. */
  listContentTopics(): Promise<string[]>;

  // ---- Quick capture ----
  captureThought(text: string): Promise<InboxItem>;
  /** Newest first. */
  listInbox(): Promise<InboxItem[]>;
  deleteInboxItem(id: string): Promise<void>;
  /** Turns a captured thought into an Idea card and removes it from the inbox. */
  inboxToContent(id: string, input?: Omit<ContentInput, 'title' | 'stage'>): Promise<ContentItem>;

  // ---- Calendar ----
  /** Occurrences in [start, end] (≤ 400 days), sorted by date then time (untimed first). */
  listPlans(start: LocalDate, end: LocalDate): Promise<PlanOccurrence[]>;
  getPlan(id: string): Promise<Plan>;
  /** `goalId` must be a habit or a numeric goal that adds up; `contentId` an existing card. */
  createPlan(input: PlanInput): Promise<Plan>;
  /** Whole series. Future ticks that drop out of a changed schedule are removed; past ones stay as history. */
  updatePlan(id: string, patch: PlanPatch): Promise<Plan>;
  /** The series, its ticks and what they counted. */
  deletePlan(id: string): Promise<void>;
  /** Done ⇄ not done for one occurrence (not in the future). A linked goal gets its check-in / +1. */
  togglePlanDone(planId: string, date: LocalDate): Promise<PlanOccurrence>;
  setPlanSkipped(planId: string, date: LocalDate, skipped: boolean): Promise<PlanOccurrence>;

  // ---- Research ----
  /** Newest first. */
  listResearch(): Promise<Research[]>;
  createResearch(input: ResearchInput): Promise<Research>;
  updateResearch(id: string, patch: ResearchPatch): Promise<Research>;
  deleteResearch(id: string): Promise<void>;

  // ---- Money ----
  /** Latest day first. Totals: `summarizeMoney`. */
  listMovements(): Promise<Movement[]>;
  createMovement(input: MovementInput): Promise<Movement>;
  updateMovement(id: string, patch: MovementPatch): Promise<Movement>;
  deleteMovement(id: string): Promise<void>;

  // ---- Today ----
  getToday(date?: LocalDate): Promise<Today>;
  /** Daily tasks and those still to do (or done on `date`, default today). */
  listTasks(date?: LocalDate): Promise<Task[]>;
  createTask(input: TaskInput): Promise<Task>;
  updateTask(id: string, patch: TaskPatch): Promise<Task>;
  /** Done ⇄ not done on `date` (default today). */
  toggleTask(id: string, date?: LocalDate): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  getPriorities(date: LocalDate): Promise<DailyPriorities>;
  /** `slot` 0–2; `null` clears it. */
  setPriority(date: LocalDate, slot: number, text: string | null): Promise<DailyPriorities>;
  togglePriority(date: LocalDate, slot: number): Promise<DailyPriorities>;
  /** Thought → plan on `date`. */
  inboxToPlan(id: string, input: { date: LocalDate; time?: string; type?: PlanType }): Promise<Plan>;
  /** Thought → first free priority slot of `date` (CONFLICT when all three are taken). */
  inboxToPriority(id: string, date: LocalDate): Promise<DailyPriorities>;

  // ---- Bookshelf ----
  /** Reading, then want to read (newest first), then finished (latest first). */
  listBooks(filter?: BookFilter): Promise<Book[]>;
  getBook(id: string): Promise<Book>;
  /** Links to `settings.readingGoalId` unless `goalId` is given (`null` = none). */
  createBook(input: BookInput): Promise<Book>;
  /** Changing `goalId` or a finished book's `finishedDate` moves its +1. */
  updateBook(id: string, patch: BookPatch): Promise<Book>;
  /** To `finished`: +1 on the linked goal (dated `date`, default today). Leaving it removes the +1. */
  setBookStatus(id: string, status: BookStatus, options?: { date?: LocalDate }): Promise<Book>;
  /** Also removes its +1. */
  deleteBook(id: string): Promise<void>;

  // ---- Settings ----
  getSettings(): Promise<AppSettings>;
  /** `contentGoalId` / `readingGoalId` must be linkable (VALIDATION otherwise). */
  updateSettings(patch: SettingsPatch): Promise<AppSettings>;

  exportData(): Promise<BackupFile>;
  /** Accepts the parsed object or the file's JSON text. */
  importData(file: unknown, options: { mode: ImportMode }): Promise<ImportResult>;
}
