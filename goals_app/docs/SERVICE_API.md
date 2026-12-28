# goals_app: Service API (for the frontend)

A static site needs no server: everything runs in the browser and is stored in its IndexedDB.
The contract is the `GoalsBackend` interface in [`src/api.ts`](../src/api.ts), with two implementations:

```ts
import { backend, createMemoryBackend, type GoalsBackend } from '../goals_app/src';

// Suggested frontend adapter: demo data while building the UI, the real thing otherwise.
const api: GoalsBackend = import.meta.env.VITE_USE_MOCK ? createMemoryBackend() : backend;

await api.initializeApp(); // once at startup, before anything else
const goal = await api.createGoal({ kind: 'numeric', areaId: 'area_health', title: 'Run 500 km', unit: 'km', targetValue: 500, aggregation: 'sum' });
await api.logProgress(goal.id, { value: 8.5 });
const dashboard = await api.getDashboard();
```

The backend source imports `dexie`, `dexie-cloud-addon` and `zod`, which resolve from the repo root's `package.json`
(run `npm ci` at the root as well as in the frontend).

## Rules

| Topic | Rule |
|---|---|
| Errors | Every function rejects with `DataError { code, message, details? }`. `code` is `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `QUOTA` (device full), `OFFLINE` (sharing only: the server could not be reached) or `DB`. For `VALIDATION`, `details` is usually a list of `field: message` strings. |
| Dates | `LocalDate` is `'YYYY-MM-DD'` in the user's calendar. Use the exported `today()`, `toLocalDate()`, `addDays()`, `parseLocalDate()`; never `toISOString().slice(0, 10)`. `createdAt`, `updatedAt`, `loggedAt` and `doneAt` are UTC timestamps. |
| Patches | A missing or `undefined` field stays as it is. `null` clears `why`, `note` or `dueDate`. Unknown fields are errors. |
| Rounding | Percentages are 0–100 and not rounded. Round only for display. |
| Changes | Results are copies. Call again after a write to refresh. |

## Startup and storage

| Function | Notes |
|---|---|
| `initializeApp()` | Opens the database and creates the 6 starting areas (Salud, Marca personal, Dinero, Aprender, Amor y amigas, Disfrutar) on the first start only. Seeded areas still carrying their old English name are renamed. In the real app (`backend`), an app with nothing of the user's in it is also filled with the example data once. Returns `{ seededAreas, demoLoaded }`. Safe to call twice. |
| `requestPersistentStorage()` | Asks the browser not to evict the data. Call it after a user action. `false` = not granted or unsupported. |
| `getStorageEstimate()` | `{ usage, quota, persisted }`; `null` where unsupported. |

## Example data

The real app (`backend`, built with `seedDemo: true`) fills an empty app with Spanish example data on its very first start: goals of every kind, entries, a content board, inbox, plans with a gym habit ticked from the calendar, priorities, books and the mandala chart. An app that already has the user's own records never gets it.

| Function | What it does |
|---|---|
| `getDemoStatus()` | `{ active }`: the example data is in the app and can be removed. |
| `clearDemoData()` | Removes every example record, plus entries on example goals, check-ins from example plans and example priority slots. The user's own records stay, and their links to removed goals or cards are dropped. The example chart goes unless its goal text was changed. Areas stay. Returns `{ removed }` (0 when not active). The example data never comes back. |

`createMemoryBackend()` with no argument starts with the example data (active). `createMemoryBackend(null, { seedDemo: true })` behaves like the real app on a first start.

## Areas

| Function | Notes |
|---|---|
| `listAreas()` | Sorted by `order`. |
| `createArea({ name, emoji, color, order? })` | `color` is `#RRGGBB`. Goes last by default. |
| `updateArea(id, patch)` | |
| `deleteArea(id)` | `CONFLICT` while it has goals, archived ones included. |

## Goals

`kind: 'numeric'` has `unit`, `startValue`, `targetValue` and `aggregation`. `kind: 'milestone'` has `milestones`.

- `aggregation: 'sum'`: each log is an increment ("ran 8 km"). The target must be above the start value.
- `aggregation: 'latest'`: each log is the current reading ("savings are €1,900"). The target may be below the start value ("weight 70 → 60 kg").

| Function | Notes |
|---|---|
| `listGoals({ areaId?, status? })` | Sorted by deadline. Includes archived goals unless filtered. |
| `getGoal(id)` | |
| `createGoal(input)` | Defaults: `startDate` today, `deadline` 2027-12-31, `startValue` 0, no milestones. |
| `updateGoal(id, patch)` | `kind` cannot change; milestones have their own functions. Set `status` to `'done'`, or to `'active'` to unarchive. |
| `archiveGoal(id)` | Hides it from summaries and keeps its data. |
| `deleteGoal(id)` | Also deletes its entries. Cannot be undone. |

`status` never changes by itself: a goal that reaches 100% gets `pace: 'done'` but stays `'active'` until the user closes it.

## Numeric progress

| Function | Notes |
|---|---|
| `logProgress(goalId, { value, date?, note? })` | `date` defaults to today; future dates are rejected. A negative `value` corrects a sum. |
| `updateEntry(entryId, patch)` / `deleteEntry(entryId)` | |
| `listEntries(goalId, { from?, to? })` | Oldest first, both ends inclusive. |

These reject milestone goals with `VALIDATION`, and the milestone functions reject numeric goals.

## Milestones

All of them return the updated goal.

| Function | Notes |
|---|---|
| `addMilestone(goalId, { title, dueDate? })` | Goes last. |
| `updateMilestone(goalId, milestoneId, { title?, dueDate? })` | |
| `toggleMilestone(goalId, milestoneId)` | Sets or clears `doneAt`. |
| `reorderMilestones(goalId, orderedIds)` | Must list every milestone exactly once. |
| `removeMilestone(goalId, milestoneId)` | |

## Progress

The optional `date` shows the state at the end of that day; by default it is now.

| Function | Returns |
|---|---|
| `getGoalProgress(id, date?)` | `{ current, percent, expectedPercent, pace, remaining, projectedFinish? }` |
| `getAreaSummary(areaId, date?)` | `{ area, percent, goalCount, doneCount, behindCount, goals }` |
| `getDashboard(date?)` | `{ date, overallPercent, goalCount, areas, behindGoals, upcomingMilestones, recentActivity }` |
| `getGoalTrend(id)` | `{ date, value, percent, expectedPercent }[]`: the start date plus one point per day with activity |

- `expectedPercent` grows evenly from 0 on `startDate` to 100 on `deadline`.
- `pace` is `ahead`, `onTrack`, `behind`, `done` or `notStarted` (start date still ahead, no progress).
- `projectedFinish` assumes the average speed so far. It is absent when done or when there is nothing to project.
- Summaries leave out archived goals. An area without goals has `percent: 0` and `goalCount: 0`.
- `upcomingMilestones` covers overdue ones (negative `daysUntil`) and the next 30 days. `recentActivity` has the latest 10.

The calculations are exported as pure functions too: `computeCurrent`, `computePercent`,
`computeExpectedPercent`, `computePace`, `projectFinish`, `computeGoalProgress`, `computeTrend`.

## Mandala chart

One 9×9 chart: a main goal, 8 focus areas ("pillars") around it, and 8 actions around each. Texts
may be empty, up to 120 characters. It is separate from areas and goals and does not count towards
their progress.

| Function | Notes |
|---|---|
| `getMandala()` | `null` until something is written. Otherwise always 8 pillars with 8 actions each, in reading order around the center. |
| `updateMandala({ goal?, pillarTitles? })` | The center block. `pillarTitles` lists all 8. |
| `updateMandalaPillar(index, { title?, actions? })` | One outer block, `index` 0–7. `actions` lists all 8 as `{ title, done }`. |
| `clearMandala()` | Deletes the chart. Cannot be undone. |

## Habits

A third goal kind: `createGoal({ kind: 'habit', areaId, title, frequency, … })` with `frequency` set to `{ per: 'day' }` or
`{ per: 'week', times: 1–7 }`. Weeks run Monday to Sunday. `updateGoal` accepts `frequency`.

| Function | |
|---|---|
| `checkIn(goalId, date?)` | Checks in for that day (default today, never in the future). `CONFLICT` if the day is already checked in. |
| `undoCheckIn(goalId, date)` | `NOT_FOUND` if the day isn't checked in. `CONFLICT` if a linked card or plan checked it in: undo it there. |
| `listEntries(goalId)` | Also works for habits: one entry per checked-in day. |

`logProgress` on a habit → `VALIDATION`.

**Progress:** for habits, `current` = periods met, `target` = periods in the window, `percent` = met / all periods
(so habits fit into pace and averages like any other goal) and `projectedFinish` is never set. `progress.habit` adds what
the habit card should **lead with**:

- `adherencePercent`: met / elapsed periods (the current period counts only once it's met). `null` at the very start.
- `streak` / `bestStreak`: consecutive met periods. An open current week doesn't break the streak until it ends.
- `thisPeriod: { done, target }`: e.g. "2 of 3 this week" (`null` outside the start–deadline window).

The visual reward (e.g. a plant that grows with the streak) is up to the UI.

Habits can be **linked** like numeric goals that add up: a posted card (and later a ticked plan) checks in on its date.
If that day is already checked in, no second check-in is written. Recent activity shows `{ type: 'checkIn', date }`.

## Content board

Cards move **Idea → To record → To edit → Ready → Posted** (`CONTENT_STAGES`: `idea`, `toRecord`, `toEdit`, `ready`, `posted`).
A sixth stage, `discarded`, holds ideas set aside. It is not a column of the board: `moveContent` puts cards in it and takes them back.
Each card has a `title`, a `format` (`reel` (default), `carousel`, `story`, `post`), an optional free-text `topic`, and
optional `hook`, `script`, `shotList` and `notes`. `author` is the name of whose idea it is.

**Posting counts toward a goal.** A card with a `goalId` adds **+1** to that goal when it moves into Posted, dated
`postedDate` (default today, never in the future). Moving it out of Posted, unlinking it or deleting it removes the +1.
Changing the goal or the posted date moves the +1. These entries carry `source: { type: 'content', id }` and are
**read-only**: `updateEntry`/`deleteEntry` reject them with `CONFLICT`, so undo them from the card instead. Show "from: ‹card›" next to them.
Only numeric goals with `aggregation: 'sum'` can be linked (otherwise `VALIDATION`). Manual logs on the same goal still work.

| Function | |
|---|---|
| `listContent({ stage? })` | Board order: by stage, then `order`. |
| `getContent(id)` | |
| `createContent({ title, format?, topic?, stage?, hook?, script?, shotList?, notes?, author?, goalId? })` | Appended to its column (default `idea`; `posted` isn't allowed here). `goalId` defaults to `settings.contentGoalId` and `author` to `settings.me`; `null` opts out. |
| `updateContent(id, patch)` | `null` clears a field. `postedDate` only applies to posted cards. Stage and order change only through `moveContent`. |
| `moveContent(id, stage, { index?, postedDate? })` | One-tap "next stage", drag-and-drop, or reorder within a column (same stage plus `index`). Returns the moved card. |
| `deleteContent(id)` | Also removes its +1. |
| `listContentTopics()` | Distinct topics in use (case-insensitive), alphabetical. Seed the chips with Fitness / Food / Lifestyle when it's empty. |

## Money

Income and expenses, shared like the content board. Amounts are whole cents and always positive; `type` (`'expense'` or `'income'`) gives the direction.

| Call | Notes |
| --- | --- |
| `listMovements()` | Latest day first. |
| `createMovement({ type, amount, category, date?, note?, author? })` | `category` is one of `MOVEMENT_CATEGORIES[type]`. `date` defaults to today and `author` (who paid or received it) to `settings.me`. |
| `updateMovement(id, patch)`, `deleteMovement(id)` | `null` clears a field. A new `type` needs a category of that type. |
| `summarizeMoney(movements, period?)` | Pure. `{ income, expense, balance, byCategory }` for a year (`'2027'`) or month (`'2027-03'`). |

## Research

Notes about content, usually an answer from Claude: `{ title, body?, link?, author? }`. `body` is Markdown, up to 30,000 characters. `link` must be http or https.

| Function | |
|---|---|
| `listResearch()` | Newest first. |
| `createResearch({ title, body?, link?, author? })` | `author` defaults to `settings.me`, and `null` opts out. |
| `updateResearch(id, patch)`, `deleteResearch(id)` | `null` clears a field. |

## Quick capture

| Function | |
|---|---|
| `captureThought(text)` | One input, one tap. Stored in the inbox (max 1000 chars). |
| `listInbox()` | Newest first. |
| `inboxToContent(id, { format?, topic?, goalId?, … })` | Turns the thought into an Idea card and removes it from the inbox. The first line becomes the title, and longer text goes into `notes`. |
| `deleteInboxItem(id)` | |

Also `inboxToPlan` / `inboxToPriority` (see Today).

## Calendar

A **plan** is something for a day: `{ title, date, time?, endTime?, type, note?, repeat?, goalId?, contentId? }`.
- `type`: `gym` 💪, `date` 💛, `plan` 📌 (default), `content` 🎥 or `other`.
- `time`/`endTime`: `HH:mm`.
- `repeat: { weekdays: [1, 3, 5], until? }`: weekdays run 0 = Sunday … 6 = Saturday, starting from `date`. This is how
  "Gym Mon/Wed/Fri 07:00" is set once.

Repeating plans are one record, and occurrences are computed. Each occurrence can be **done** or **skipped**.

| Function | |
|---|---|
| `listPlans(start, end)` | `PlanOccurrence[]` = `{ plan, date, done, skipped }`, sorted by date then time (untimed first). At most 400 days per call. |
| `getPlan(id)` | |
| `createPlan(input)` / `updatePlan(id, patch)` | `updatePlan` applies to the whole series, and `null` clears a field. |
| `deletePlan(id)` | Deletes the series, its ticks and what they counted. |
| `togglePlanDone(planId, date)` | Done ⇄ not done (never in the future). Ticking clears a skip. Returns the occurrence. |
| `setPlanSkipped(planId, date, skipped)` | Skipping clears done. Future dates are allowed. |

**Links:**
- `goalId` (a habit, or a numeric goal that adds up): ticking an occurrence checks the habit in (or adds +1) on that
  date, and unticking removes it. If the habit is already checked in that day, no second check-in is written. These
  entries carry `source: { type: 'plan', id, date }` and are read-only.
- `contentId` is a display link only: opening the plan opens the card.

**Schedule changes:** ticks on future dates that drop out of the schedule are removed. Past ticks stay as history and
still show in `listPlans` as done. Changing `goalId` moves the past check-ins to the new goal.

Deleting a goal or card unlinks the plans that point to it.

## Today

| Function | |
|---|---|
| `getToday(date?)` | `{ date, plans, priorities, carryOver, tasks, contentToRecord, contentToEdit, milestonesDue, habitsDue, inboxCount }` |
| `listTasks(date?)` | Daily tasks, plus the others until the day they are done. Oldest first. A task is done on `date` when `doneDate === date`. |
| `createTask({ title, daily? })`, `updateTask(id, patch)`, `deleteTask(id)` | `daily` tasks start over every day. |
| `toggleTask(id, date?)` | Done ⇄ not done. |
| `getPriorities(date)` | `{ date, slots: [p, p, p] }`. `slots` always has 3 entries, and `null` = empty. |
| `setPriority(date, slot 0–2, text \| null)` | Sets, renames or clears a slot. |
| `togglePriority(date, slot)` | Done ⇄ not done. |
| `inboxToPlan(id, { date, time?, type? })` | Captured thought → plan (the first line becomes the title, the full text goes into the note). |
| `inboxToPriority(id, date)` | Captured thought → first free slot. `CONFLICT` when all three are taken. |

- `carryOver`: yesterday's priorities that weren't done and aren't already on today's list. Offer "carry over" with
  `setPriority`.
- `milestonesDue`: open milestones of active goals that are due today or overdue.
- `habitsDue`: active habits whose current period isn't met yet (daily: not checked in today).

## Bookshelf

A book is `{ title, author?, status, startedDate?, finishedDate?, rating? (1–5), notes?, goalId? }`, and `status` is
`want`, `reading` or `finished`.

| Function | |
|---|---|
| `listBooks({ status? })` | Reading first, then want to read (newest first), then finished (latest first). |
| `getBook(id)` | |
| `createBook({ title, author?, status?, rating?, notes?, goalId? })` | `status` is `want` (default) or `reading` (sets `startedDate` to today). `goalId` defaults to `settings.readingGoalId`, and `null` opts out. |
| `updateBook(id, patch)` | `null` clears a field. `finishedDate` only applies to finished books and moves the +1 with it. |
| `setBookStatus(id, status, { date? })` | To `finished`: adds +1 to the linked goal on `date` (default today, never in the future). Leaving `finished` removes it. Moving to `reading` sets `startedDate` if it's missing. |
| `deleteBook(id)` | Also removes its +1. |

Book +1s carry `source: { type: 'book', id }` and are read-only, like card and plan entries.

## Settings

| Function | |
|---|---|
| `getSettings()` | `{ contentGoalId?, readingGoalId?, me? }` |
| `updateSettings({ contentGoalId?, readingGoalId?, me? })` | The default goals for new cards and new books (`null` clears). They must be linkable. Deleting the goal clears the setting. `me` is the name of the person using this device. |

A goal that cards count toward can't stop being linkable (`updateGoal` → `CONFLICT`). Deleting it leaves its cards
in place, unlinked.

`getDashboard()` also returns `contentCounts` (cards per stage) and `inboxCount`.

## Backup

| Function | Notes |
|---|---|
| `exportData()` | A `BackupFile` object. The UI turns it into a download with `JSON.stringify`. |
| `importData(file, { mode })` | Takes the object or the file's text. Checked completely before writing, and written all or nothing. Returns imported and skipped counts. `replace` is refused with `CONFLICT` while sharing, because it would delete the other person's cards. |

- `mode: 'replace'` deletes everything first. Ask the user to confirm.
- `mode: 'merge'` adds what is missing. When a goal, content card or the mandala chart exists on both sides, the most recently updated one wins. Areas, entries, inbox items and settings that already exist stay as they are.
- Either way, **cards are the truth**: after an import every card's +1 is rebuilt from its stage and goal, and links to goals that no longer exist are dropped. Backups made before the content board existed import fine.

Clearing the browser's site data deletes the goals, so remind the user to export now and then.

## Sharing

`sharing` (optional, separate from `backend`) shares the content board, the research notes, and income and expenses with one other person through [Dexie Cloud](https://dexie.org/cloud). Everything else stays on the device. Nothing is contacted until someone signs in.

| Function | Notes |
|---|---|
| `start()` | Once at startup, after `initializeApp()`. Reconnects if this device had signed in. |
| `getState()`, `subscribe(fn)` | `SharingState`, for `useSyncExternalStore`. `phase` is `signedOut`, `signedIn` or `sharing`. |
| `onChange(fn)` | The other person's changes arrived: refresh what is shown. |
| `signIn(email)`, `signOut()` | Sign-in asks for an emailed code through `state.prompt`. Closing it rejects `signIn`. |
| `invite(email)`, `accept(id)`, `reject(id)` | Connecting removes the example data and combines both people's cards. |
| `resume()` | Connects another device of the same person (`state.existing`). |
| `signCards(name, previous?)` | Puts `name` as author on the shared cards this person added. |
| `stop()` | Ends sharing. Both keep a copy of everything. |

How it works: the app keeps using its own database. `src/sync/mirror.ts` compares it with a shared copy and moves changes both ways, following the rules in `src/core/sync`:

- Edits to different fields of a card are both kept. For the same field, the latest edit wins. Deleting wins over editing.
- `goalId` is never shared, so a card only counts toward the goal of whoever linked it.
- **A new field in `contentSchema`, `researchSchema` or `movementSchema` is shared automatically.** If it must stay private, add it to `PRIVATE_FIELDS`; if it only makes sense together with others, add it to `GROUPS`.
- The calendar was shared in the first version. Plans still in a space are ignored and must not be deleted while someone may use that version, which would delete them from its device.
- Research travels in the shared `content` table with `kind: 'research'`, and money with `kind: 'movements'`, because people already sharing only have permission for that table.
- Records a device cannot read (made by a newer version of the app) are left alone until it updates.

The database address in `src/index.ts` is public. Its key file must never be committed. Accounts, allowed sites and who may sign in are managed at https://manager.dexie.cloud.
