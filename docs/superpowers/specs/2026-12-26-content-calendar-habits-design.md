# Content board, quick capture, calendar + Today, habits, bookshelf: design

Date: 2026-12-26 · Repo: `dieguitoml/orange-goals` · Base: `main` @ 345eb90

## Intent

Irene is building a personal Instagram brand around fitness and lifestyle in 2027. Right now ideas get lost, and
there's no single place that shows which ones still need recording, editing, or are ready to post. Posting
consistently is itself a 2027 goal, so **posting has to count toward a goal** automatically.

The rest of this round comes from the "ADHD Brain Ultimate Dashboard" (a Claude-artifact life planner): a quick-capture bar, a
Today view, habits with a visual reward, and a bookshelf. Irene also wants a **calendar for day plans** (gym, dates,
plans). It feeds the Today view, and the app should become the thing she opens every morning, not only a place to log
progress.

## Goals

- A content pipeline board: **Idea → To record → To edit → Ready → Posted**. Each card has a title, a format, a topic, and notes.
- Posting a card adds **+1 to a linked goal** (e.g. "Post 3×/week", "100 posts in 2027"). Un-posting or deleting the card
  removes that +1.
- A quick-capture bar: jot down a thought in one tap, then sort it later into a content idea, a plan, a Today priority, or the bin.
- A standalone calendar of day plans, with repeating plans (e.g. "Gym Mon/Wed/Fri 07:00") and per-day completion.
- A Today view: today's plans, top 3 priorities, the content waiting to be recorded or edited, milestones due, and habits due.
- Habits as a third goal kind (daily, or N× per week), with streaks and a growing visual.
- A bookshelf: want to read / reading / finished, with notes. Finishing a book adds +1 to a linked reading goal.
- The same linking mechanism for every "this counts toward that" case (posts, books, gym plans → habits).

## Non-goals (this round)

- Syncing with or exporting to Google or Apple calendars (standalone was chosen; see Approaches).
- Posting to Instagram, pulling Instagram analytics, captions or hashtag tools, brand deals.
- Bills/budget, faith pages, AI reading of uploads (from the dashboard product; explicitly skipped).
- Notifications and reminders (a PWA on iOS can't do these reliably without a push server).
- Multiple users or devices. Data stays in this browser plus JSON backups.

## Anti-goals (a failure even if it works)

- A goal's number disagreeing with the board: a posted card with no +1, or a +1 left over after un-posting.
- Capture that takes more than one tap and typing. If capturing is slow, ideas get lost again.
- Breaking existing data: a schema upgrade or a backup import that loses goals, entries or the mandala.
- The mock and real backends behaving differently. The frontend is built against the mock.

## Constraints (from the codebase)

- No server. `goals_app/` runs in the browser on IndexedDB (Dexie). `GoalsDB` is at **version 1**. New tables need
  `this.version(2)`, and published versions must never be edited (`goals_app/src/data/database.ts`).
- Two backends, `createDexieBackend()` and `createMemoryBackend()`, implement `GoalsBackend` (`goals_app/src/api.ts`).
  Rules go into **pure functions in `goals_app/src/core/`** (the pattern of `core/goals/operations.ts`) so the two can't
  disagree. `src/tests/contract.test.ts` runs against both.
- Every function rejects with `DataError` and validates with zod (`core/validation`).
- Backups (`core/types/backup.ts`): `format: 'goals-app-backup'`, `schemaVersion: 1`, `BackupData` with optional
  `mandala`. Each new collection is an **optional** array, so old backups still import. `ImportResult` gains a count per
  collection.
- The frontend talks only to `frontend/src/services/backend.ts` (`api`). The contract doc is `goals_app/docs/SERVICE_API.md`.
- Dates are `LocalDate` `'YYYY-MM-DD'` through the existing `core/utils/dates` helpers, never `toISOString().slice(0,10)`.
- `computePace()` (`core/progress/pace.ts`) is a placeholder Irene still has to decide on. Don't change its rule.

## Approaches considered

### How "X counts toward a goal" works (picked: **A**)

- **A. Auto-logged entries (picked).** The source event (card posted, book finished, plan done) writes a normal
  `ProgressEntry` (+1) on the linked goal, tagged with its source. Undoing the event deletes that entry. Charts, pace,
  trend and backup all keep working, because to them it's just an entry, and manual logs still work on the same goal.
  Cost: the backend has to keep the source and its entry in sync atomically.
- **B. Counted goals.** A new goal kind whose value is a live count of posted cards. It can never drift, but it allows no manual
  logs and needs a third code path in every progress, trend and summary function.
- **C. Wired separately for each feature.** Rejected: three copies of the same logic that drift apart.

### Calendar (picked: **standalone**)

- **Standalone (picked):** plans live only in the app. Simple, private, offline.
- An ICS export/subscription: there's no server, so it would be a file to re-import. Deferred.
- Two-way sync with Google Calendar: client-side OAuth, the biggest scope and the most privacy setup. Deferred.

### Habits

Habits become a **goal kind** (`'habit'`), not a separate feature, so they appear in areas, the dashboard and pace like
other goals. Check-ins are `ProgressEntry` rows with value 1, which lets mechanism A link a "Gym" plan to a habit with no
extra machinery.

## Design

### 0. Links (shared by everything below)

- `ProgressEntry` gains `source?: { type: 'content' | 'plan' | 'book'; id: string; date?: LocalDate }`. `date` identifies a single
  occurrence of a repeating plan.
- A **linkable goal** is a numeric goal with `aggregation: 'sum'`, or a habit goal. Linking to anything else → `VALIDATION`.
- **Creating** the source event writes the entry, and **undoing** it deletes the entry. Both happen in the same Dexie
  transaction as the source change, with the memory backend equivalent. The entry date is the event's date (the post
  date, the finish date, or the plan date).
- Changing a source's linked goal moves its existing entry to the new goal. Unlinking deletes it.
- *(Builder's call)* Source dates can't be in the future (posted date, finish date, plan tick), matching today's
  "no future entries" rule. Scheduling a post means leaving it in Ready.
- Sourced entries are **read-only** through `updateEntry`/`deleteEntry` → `CONFLICT` ("undo it from the card / plan /
  book"). Only the source's own actions change them.
- Deleting a goal clears `goalId` on every source that links to it (and its entries go with the goal, as today). Archived
  goals keep counting.
- `listEntries` returns `source` so the UI can show "from: Gym bag video".

### 1. Content board + quick capture (PR 1)

**ContentItem** (new table `content`):
`{ id, title, format: 'reel' | 'carousel' | 'story' | 'post', topic?: string, stage: 'idea' | 'toRecord' | 'toEdit' | 'ready' | 'posted',
hook?, script?, shotList?, notes?, goalId?, postedDate?: LocalDate, order, createdAt, updatedAt }`

- `topic` is free text. The API exposes `listContentTopics()` (distinct topics in use) for suggestion chips. The UI seeds
  the suggestions with Fitness, Food and Lifestyle when there are none.
- `order` is per stage, for manual sorting inside a column.
- New cards get `goalId` from a **default content goal** setting (`settings.contentGoalId`, stored in `meta`) when it's set.
  A card can override it.
- API: `listContent({ stage? })`, `getContent(id)`, `createContent(input)`, `updateContent(id, patch)`,
  `moveContent(id, stage, { postedDate?, index? })`, `deleteContent(id)`, `listContentTopics()`,
  `getSettings()` / `updateSettings({ contentGoalId? })`.
- Moving **into** `posted` sets `postedDate` (default today) and writes the linked entry. Moving **out of** `posted` clears
  `postedDate` and deletes the entry. Deleting a posted card deletes its entry.
- `Dashboard` gains `contentCounts: Record<stage, number>`.

**InboxItem** (new table `inbox`): `{ id, text, createdAt }`

- API: `captureThought(text)`, `listInbox()` (newest first), `deleteInboxItem(id)`, plus the triage functions, each of
  which atomically creates the target and deletes the inbox item:
  `inboxToContent(id, { format?, topic? })` (the text becomes the title, stage `idea`), `inboxToPlan(id, { date, time? })`,
  `inboxToPriority(id, date)`.
- `Dashboard` gains `inboxCount`.

### 2. Calendar + Today (PR 3, after habits, so plans can link to habits)

**Plan** (new table `plans`):
`{ id, title, date: LocalDate, time?: 'HH:mm', endTime?: 'HH:mm', type: 'gym' | 'date' | 'plan' | 'content' | 'other', note?,
repeat?: { weekdays: number[] /* 0=Sun..6 */; until?: LocalDate }, goalId?, contentId?, createdAt, updatedAt }`

- For a repeating plan, `date` is the first occurrence. Occurrences are computed and never stored.
- **PlanOccurrenceState** (new table `planStates`, key `[planId+date]`): `{ planId, date, doneAt?, skipped? }`. Single
  plans use the same table with `date = plan.date`.
- API: `listPlans(start, end)` → `PlanOccurrence[]` (`{ plan, date, done, skipped }`, sorted by date then time, with untimed
  plans first). Also `createPlan`, `updatePlan(id, patch)` (applies to the whole series), `deletePlan(id)` (the series, its
  states and its entries), `togglePlanDone(planId, date)`, `skipOccurrence(planId, date)` / `unskip`.
- *(Builder's call)* Changing a series' schedule keeps the states (and entries) of past dates (≤ today) as history,
  even when those dates are no longer in the series, and deletes the states and entries of future dates that dropped
  out. `listPlans` still returns those past occurrences as done. The same rule applies when a single plan's `date` moves.
- Ticking a plan that has `goalId` writes the linked entry with `source { type: 'plan', id, date }`, and unticking removes
  it. `contentId` is only a link for display: opening the plan opens the card. It doesn't move stages.
- Validation: `time`/`endTime` are `HH:mm`, `endTime` must be ≥ `time`, `weekdays` must be non-empty and unique, and
  `until` must be ≥ `date`.

**DailyPriorities** (stored in `meta`, key `priorities:YYYY-MM-DD`): up to 3 `{ id, text, doneAt? }`.
API: `setPriority(date, slot 0-2, text | null)`, `togglePriority(date, slot)`.

**Today**: `getToday(date?)` →
`{ date, plans: PlanOccurrence[], priorities, carryOver /* yesterday's undone priorities */, contentToRecord, contentToEdit,
milestonesDue /* due ≤ date, open */, habitsDue /* habit goals not yet met this period */, inboxCount }`.

### 3. Habits (PR 2)

- `GoalKind` gains `'habit'`. `HabitGoal extends GoalBase { kind: 'habit'; frequency: { per: 'day' } | { per: 'week'; times: 1-7 } }`.
  The week starts on Monday.
- Check-ins are `ProgressEntry` rows (value 1, **at most one per habit per day**). API: `checkIn(goalId, date?)` and
  `undoCheckIn(goalId, date)`. *(Builder's call:)* a manual check-in on a day that's already checked in → `CONFLICT`.
  Ticking a plan linked to a habit on a day that's already checked in (by hand or by another plan) marks the plan done
  but writes **no second entry**. Unticking removes only an entry that plan created itself. `undoCheckIn` on a
  plan-sourced day → `CONFLICT` ("untick the plan").
- Progress (in `core/progress`): a **period** is a day or a week. *(Builder's call; the first draft's formula broke
  `computePace`.)* `current` = periods met, `target` = total periods in the window, `percent` = met / total and
  `expectedPercent` = elapsed / total. Habits then sit in pace, averages and projected finish exactly like other
  goals. For display, `GoalProgress` gains optional `adherencePercent` (met / elapsed, where the current period counts
  only once it's met), `streak` (consecutive met periods ending at the current or previous period) and `bestStreak`.
  The habit card leads with adherence and streak.
- Trend: one point per period with the cumulative periods met against the expected count.
- The visual reward is **frontend only**: a plant whose stage comes from `streak`. The backend just supplies `streak`.

### 4. Bookshelf (PR 4)

**Book** (new table `books`):
`{ id, title, author?, status: 'want' | 'reading' | 'finished', startedDate?, finishedDate?, rating?: 1-5, notes?, goalId?,
createdAt, updatedAt }`

- API: `listBooks({ status? })`, `createBook`, `updateBook`, `setBookStatus(id, status, { date? })`, `deleteBook`.
- Moving to `finished` sets `finishedDate` (default today) and writes the linked entry. Leaving `finished` removes it.
  A **default reading goal** setting (`settings.readingGoalId`) works like the content one.

### Storage & backup

- `GoalsDB.version(2)` adds `content: 'id, stage, goalId'`, `inbox: 'id, createdAt'`. PR 2 adds `version(3)`:
  `plans: 'id, date, goalId'`, `planStates: '[planId+date], planId'`. PR 4 adds `version(4)`: `books: 'id, status, goalId'`.
  The entries index gains `source.id` where it's needed for lookups. Each PR adds its own version, with an upgrade test
  that opens a v1 database containing data.
- `BackupData` gains optional `content`, `inbox`, `plans`, `planStates`, `books`, `settings`, `priorities`, and
  `ImportResult` gains their counts. `schemaVersion` stays 1, since the fields are additive and optional.
- *(Builder's call)* **Sources are the truth on import.** Content, plans, plan states and books are picked like goals
  (merge: the newer `updatedAt` wins; plan states and inbox items: existing ones are kept). Then every sourced entry is
  **rebuilt** from the final sources: imported sourced entries are dropped and regenerated, so a posted card always has
  exactly its +1. Links to goals that don't exist after the import are dropped, in both modes, without failing.

### Frontend (frontend agent, per PR)

- PR 1: a **Content** tab with a 5-column board (horizontal swipe on phones, one-tap "next stage" button, card sheet with
  hook/script/shot list), a capture bar at the top of Overview, and an Inbox sheet with the triage actions.
- PR 2: a **Calendar** tab (month + week, day sheet, plan form with repeat days and an optional habit/content link) and
  **Today** as the new home screen. Overview stays a tab.
- PR 3: habit goals in the new-goal sheet, a check-in button on cards and on Today, and the streak plant.
- PR 4: a **Books** tab grouped by status, with a book sheet.

## Delivery

Four PRs, in this order: content + capture, habits, calendar + Today, books. Each has the backend change (contract doc + both backends + tests) first and then the frontend. The
frontend agent builds against `createMemoryBackend()`, which gets demo data for each new feature.

## Left to the builder

- Exact component structure and styling, drag vs. buttons for reordering, and the board layout on desktop.
- The plant's artwork and how many growth stages it has.
- Demo data contents.
- Whether `listPlans` caps how far it expands a range (e.g. 400 days).
