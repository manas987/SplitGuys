# Web data and state

> `apps/web/src/lib` helpers, how views get data, the expense form state, toasts and offline UI. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/lib/api.ts` | the single `api` (`createApi`, cookie mode) and `toLogin()` |
| `apps/web/src/lib/queries.ts` | conditional hooks `useExpenseMaybe`, `useGroupMaybe`, `useFriendMaybe` (disabled when id is empty) |
| `@repo/core` `expenseForm.ts` | pure add/edit expense form state → wire body (shared with mobile) |
| `apps/web/src/lib/composer.ts` | `usesToggles`, `dateChipLabel`, `suggestCategory` re-export |
| `apps/web/src/lib/format.ts` | display formatting, dates, `safeNext`, activity text |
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
`balanceTone`/`Tone`, `sortBalances`, `initials`, `avatarTint`, `dayLabel`, `monthLabel`, `dateBlock`, `longDate`, `relativeTime`, `todayIso` (local date), `safeNext`, `activityEffect`, `activityText`, `amountTyped` (input sanitizer, strips commas), `monthGrid`, `REPO_URL`.

### Toasts (`lib/toast.ts`)
One toast at a time: `toast(message, {duration = 4000, action})` replaces the current one; `toastUndo(message, undo)` adds an Undo action; `dismissToast`, `getToasts`, `subscribeToasts`. `Toaster` subscribes with `useSyncExternalStore`. Callable from anywhere, no context.

### URL state (`lib/useQueryParam.ts`)
`useQueryParams()` → `{params, set(patch)}`; `set` merges, deletes `null` keys and `router.push`es with `scroll: false`. `closeOverlay` nulls every overlay key.

### Offline UI
`OfflineBanner` (when `useOnline()` is false), pending rows inside `ExpenseList` ("Saving"/failed, tap failed to retry), `PendingWrites` box for queued comments. Model: [../architecture/offline-and-sync.md](../architecture/offline-and-sync.md).

## Rules and invariants
- Never convert money with `Number()`; use `parseMoney`/`toDecimalString` .
- One `api` instance (`lib/api.ts`); parallel 401s navigate once (`redirecting` flag) with `location.replace`.
- Theme choice lives in `localStorage.theme` (`light`/`dark`; absent = system).

## Tests
`composer.test.ts`, `components/SplitEditor.test.tsx`, `format.test.ts`, `toast.test.ts`, `api.test.ts`, `hydration.test.tsx`; `components/OfflineSync.test.tsx`.

## Gotchas
- Amount sanitizers still differ between web and mobile (C-02); dates mix locales (U-16, C-04).
- Toast is replaced by the next one and lasts 4 s, so Undo is easy to miss (U-09).
- `toast.test.ts` is timing-sensitive (T-05).

## Known issues
B-19, B-24, U-09, U-16, C-02, C-03, C-04, T-05.
