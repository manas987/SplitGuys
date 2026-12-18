# Web data and state

> `apps/web/src/lib` helpers, how views get data, the expense form state, toasts and offline UI. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/web/src/lib/api.ts` | the single `api` (`createApi`, cookie mode) and `toLogin()` |
| `apps/web/src/lib/queries.ts` | conditional hooks `useExpenseMaybe`, `useGroupMaybe`, `useFriendMaybe` (disabled when id is empty) |
| `@repo/core` `expenseForm.ts` | pure add/edit expense form state → wire body (shared with mobile) |
| `apps/web/src/lib/composer.ts` | `usesToggles`, `dateChipLabel`, `suggestCategory` re-export |
| `apps/web/src/lib/format.ts` | web-only display bits and `safeNext` (shared wording and dates are in `@repo/core`) |
| `apps/web/src/lib/toast.ts` | module-level toast store |
| `apps/web/src/lib/useQueryParam.ts` | `useQueryParams`, `OVERLAY_KEYS`, `closeOverlay` |
| `apps/web/src/lib/cn.ts` | `cn()` = `twMerge(clsx(...))` |
| `packages/api-client/src/react/*` | all query/mutation hooks ([../packages/api-client.md](../packages/api-client.md)) |

## How it works
### Reading data
Views call hooks from `@repo/api-client/react` (`useBalances`, `useGroup(id)`, `useExpenses(filter)`, …). They are hydration-safe (`useHeld`), so the first client render shows skeletons (`components/States.tsx`) like the server did, then cached data. `lib/queries.ts` adds `*Maybe` variants for overlays that may not have an id yet.

### Writing data
- Money writes use the queued hooks: `useCreateExpense().fire(input)`, `useUpdateExpense().fire({expenseId, input})` (`AddExpenseModal.tsx:41`), `useCreatePayment().fire(...)` (`SettleUpModal.tsx:81`), `useCreateComment`. `fire` never waits; the row appears immediately as pending via `useWithPending` in `ExpenseList`.
- Other writes use normal mutation hooks with `mutate(vars, {onSuccess, onError})` and a toast.

### Expense form (`@repo/core` `expenseForm.ts`, `lib/composer.ts`)
- Shared with mobile (see [../packages/core.md](../packages/core.md)): `ExpenseForm` (raw strings, one `payer`, `people`, `included` for equal/adjustment, `values`), `newForm`, `formFromExpense(e, people)`, `buildExpenseInput(f)` → `{ok, body, shares}` or `{ok: false, code, error}`, `previewShares`, `leftover`, `switchSplit`, `isDirty`, `formErrorMessage(code)`.
- `ExpenseComposer` keeps `people` = the members shown; exact/percent/shares use every person with a non-blank value.
- `AddExpenseModal` asks before discarding a dirty form (Esc, overlay, swipe, ✕, Cancel) via `window.confirm`.
- `composer.ts`: `usesToggles`, `dateChipLabel`, re-exports `suggestCategory`.

### Formatting (`lib/format.ts`)
`REPO_URL`, `sortBalances`, `avatarTint` (palette slot from core `tintIndex`), `dateBlock`, `safeNext`. Everything shared (dates, `balanceTone`, `initials`, `activityText`/`activityEffect`, `userMeta`, `netLabel`) comes from `@repo/core`.

### Toasts (`lib/toast.ts`)
Stacked pills: `toast(message, {duration?, action})` (4 s, or 8 s with an action) replaces plain toasts but never an Undo toast; `toastUndo(message, undo)` adds an Undo action; `dismissToast(id?)`, `getToasts`, `subscribeToasts`. `Toaster` subscribes with `useSyncExternalStore`. Callable from anywhere, no context.

### URL state (`lib/useQueryParam.ts`)
`useQueryParams()` → `{params, set(patch)}`; `set` merges, deletes `null` keys and writes the URL with native `history.pushState`/`replaceState` (Next syncs `useSearchParams`; no server request, so overlays open and close offline), or `router.back()` to close one it opened (forgotten on any browser Back/Forward, so a deep-linked overlay closes with a replace and never leaves the app). Every opener goes through `set`, including the sidebar/FAB Add button (`useOpenAdd`). `closeOverlay` nulls every overlay key.

### Offline UI
`OfflineBanner` (when `useOnline()` is false), pending rows inside `ExpenseList` ("Saving"/failed, tap failed to retry), `PendingWrites` box for queued comments. Model: [../architecture/offline-and-sync.md](../architecture/offline-and-sync.md).

## Rules and invariants
- Never convert money with `Number()`; use `parseMoney`/`toDecimalString` .
- One `api` instance (`lib/api.ts`); parallel 401s navigate once (`redirecting` flag) with `location.replace`.
- Theme choice lives in `localStorage.theme` (`light`/`dark`; absent = system).

## Tests
`composer.test.ts`, `components/SplitEditor.test.tsx`, `format.test.ts`, `toast.test.ts`, `api.test.ts`, `hydration.test.tsx`; `components/OfflineSync.test.tsx`.

## Gotchas
- Shared wording, dates, initials and settle options come from `@repo/core` (`display.ts`, `dates.ts`, `activity.ts`, `settle.ts`); `lib/format.ts` keeps only web bits (`REPO_URL`, `sortBalances`, `avatarTint`, `dateBlock`, `safeNext`).
- Toasts follow core `pushToast`: a new toast replaces plain ones, never an Undo toast; Undo lasts 8 s (`UNDO_MS`), others 4 s; at most 3 stack.
- `toast.test.ts` uses fake timers.
- `lib/api.ts` `leaveTo(url)`: a hard redirect a racing 401 bounce can't override (used after account deletion).

## Known issues
None.
