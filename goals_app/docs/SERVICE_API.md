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

The backend source imports `dexie` and `zod`, which resolve from the repo root's `package.json`
(run `npm ci` at the root as well as in the frontend).

## Rules

| Topic | Rule |
|---|---|
| Errors | Every function rejects with `DataError { code, message, details? }`. `code` is `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `QUOTA` (device full) or `DB`. For `VALIDATION`, `details` is usually a list of `field: message` strings. |
| Dates | `LocalDate` is `'YYYY-MM-DD'` in the user's calendar. Use the exported `today()`, `toLocalDate()`, `addDays()`, `parseLocalDate()`; never `toISOString().slice(0, 10)`. `createdAt`, `updatedAt`, `loggedAt` and `doneAt` are UTC timestamps. |
| Patches | A missing or `undefined` field stays as it is. `null` clears `why`, `note` or `dueDate`. Unknown fields are errors. |
| Rounding | Percentages are 0–100 and not rounded. Round only for display. |
| Changes | Results are copies. Call again after a write to refresh. |

## Startup and storage

| Function | Notes |
|---|---|
| `initializeApp()` | Opens the database, and creates the 6 starting areas on the first start only. Safe to call twice. |
| `requestPersistentStorage()` | Asks the browser not to evict the data. Call it after a user action. `false` = not granted or unsupported. |
| `getStorageEstimate()` | `{ usage, quota, persisted }`; `null` where unsupported. |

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

## Backup

| Function | Notes |
|---|---|
| `exportData()` | A `BackupFile` object. The UI turns it into a download with `JSON.stringify`. |
| `importData(file, { mode })` | Takes the object or the file's text. Checked completely before writing, and written all or nothing. Returns imported and skipped counts. |

- `mode: 'replace'` deletes everything first. Ask the user to confirm.
- `mode: 'merge'` adds what is missing. When a goal or the mandala chart exists on both sides the most recently updated one wins; areas and entries that already exist stay as they are.

Clearing the browser's site data deletes the goals, so remind the user to export now and then.
