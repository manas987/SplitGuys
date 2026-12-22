# x-web-shared-ui: apps/web shared UI + app shell

All paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [high] A rejected expense, edit, delete or payment can never be dismissed on web, and locks the row
- Where: apps/web/src/components/ExpenseList.tsx:57; apps/web/src/components/PendingWrites.tsx:39
- Trigger: any queued write the server rejects for good, e.g. edit an expense someone else just changed (409 STALE_EDIT), or a create that returns 400.
- Impact: the failed row only offers "tap to retry", and `dismissWrite` is offered only for comments, so the write is persisted and listed until sign-out. For a failed edit or delete the real expense cannot be opened at all (the list shows my rejected values, and retry gets 409 again), although the stale-edit design expects reopening it to show the other version. docs/architecture/offline-and-sync.md:43 says dismissing lives in the "Waiting to sync" box, which never lists these kinds.
- Confidence: high
- Fix idea: give failed rows a Dismiss action (and open the saved expense for failed edit/delete).

### [medium] "Payment recorded" / "Added" from a page without an expense list: a rejection is never shown
- Where: apps/web/src/components/SettleUpModal.tsx:92; apps/web/src/components/AddExpenseModal.tsx:54; apps/web/src/views/DashboardView.tsx:99
- Trigger: on /dashboard (or Groups, Activity, Spending) settle up or add an expense, and the server rejects it (balance changed, member removed, etc.).
- Impact: the success toast shows and the modal closes; the only failure indicator is a row inside expense lists, which that page does not have (its `PendingWrites` box lists comments only). The user believes money was recorded.
- Confidence: high
- Fix idea: toast on queued-write failure globally (same place as `watchConflicts`), or list failed writes of every kind in `PendingWrites`.

### [medium] Typing "n" in an open dropdown opens the Add expense modal
- Where: apps/web/src/components/Overlays.tsx:18-19
- Trigger: open a Radix Select outside a dialog (Account → Default currency, or a filter select) and type "n" to jump to NOK/NZD; same with the closed trigger focused.
- Impact: the typeahead key bubbles to `window` (Radix does not stop it; the listbox is not `input/select` and not `role=dialog`), so `?add=1` opens over the dropdown.
- Confidence: high
- Fix idea: also ignore events whose target is inside `[role=listbox],[role=combobox]`, or `e.defaultPrevented`.

### [medium] Deleting the account can leave the whole cached data set in localStorage
- Where: apps/web/src/views/DeleteAccountDialog.tsx:45; packages/api-client/src/react/mutations.ts:47; packages/api-client/src/react/offline.ts:235-237
- Trigger: delete the account; the request answers within 1 s of the last persister write (throttleTime 1000).
- Impact: `qc.clear()` only schedules the throttled write and `leaveTo` unloads the page immediately, so `splitguys-cache` (email, friends, expenses, balances) stays on the device. The web never removes `CACHE_KEY` directly, despite its comment "sign-out deletes it right away".
- Confidence: medium
- Fix idea: `localStorage.removeItem(CACHE_KEY)` in the delete and sign-out success handlers.

### [medium] Browser/Android Back discards a half-typed expense without asking
- Where: apps/web/src/components/AddExpenseModal.tsx:42-45; apps/web/src/lib/useQueryParam.ts:13
- Trigger: open Add or Edit expense, type, press Back (or swipe back on a phone).
- Impact: popstate removes `?add`/`?edit` and `Overlays` unmounts the modal; `requestClose` and its discard confirmation are bypassed, so the input is lost.
- Confidence: high
- Fix idea: keep the draft (sessionStorage) or intercept popstate while dirty.

### [low] Clicking a toast counts as clicking outside the open dialog
- Where: apps/web/src/components/Toaster.tsx:13; apps/web/src/components/ui/dialog.tsx:49
- Trigger: delete an expense in the drawer, then click "Undo" (or any toast while Add expense is open).
- Impact: Radix treats it as an outside pointer-down: the drawer closes, or the discard prompt appears. Keyboard users cannot reach Undo while focus is trapped in the drawer.
- Confidence: medium
- Fix idea: `onInteractOutside` preventDefault when the target is inside the toaster.

### [low] Settle up and Add expense show a skeleton forever when a needed query fails or is paused
- Where: apps/web/src/components/SettleUpModal.tsx:54; apps/web/src/components/AddExpenseModal.tsx:46
- Trigger: offline, open Settle for a friend/group never visited; or `?settle=1&friendId=<unknown>`; or groups/friends fail with no cache.
- Impact: loading placeholders with no error, offline message or retry.
- Confidence: high
- Fix idea: render `ErrorState` for query errors and an offline note for paused queries.

### [low] A failed Restore is silent
- Where: apps/web/src/components/ExpenseDrawer.tsx:90 and :101
- Trigger: Restore (button or Undo toast) when the server refuses or the network drops.
- Impact: `restore.mutate` has no `onError` and there is no global mutation error handler, so nothing happens and the expense stays deleted.
- Confidence: high
- Fix idea: toast on error.

### [low] Pressing Enter twice in "+ Add person" loses the added friend's selection
- Where: apps/web/src/components/ComposerContext.tsx:31-44
- Trigger: press Enter twice quickly in the email or name field (the Button is disabled while pending, the Enter handler is not).
- Impact: React Query runs mutate-level callbacks only for the last call, so the first `onSuccess` (select the friend, close the row) never runs and the second shows "Already a friend".
- Confidence: medium
- Fix idea: return early from `submit` when `add.isPending`.

### [low] Offline fallback serves the dashboard document under other URLs, and old chunks are never evicted
- Where: apps/web/public/sw.js:3, :22-24, :29
- Trigger: offline, hard-load a page never loaded before (for example /groups/<id>); separately, many deploys.
- Impact: the cached /dashboard HTML is returned for a different route (wrong page or hydration mismatch). `CACHE` is a constant, so every deploy's hashed assets accumulate in the cache.
- Confidence: medium (fallback), high (no eviction)
- Fix idea: fall back with a redirect to /dashboard; bump the cache name per build.

### [low] Dark mode: the red confirm button fails contrast
- Where: apps/web/src/components/ui/button.tsx:15; apps/web/src/app/globals.css:65, :101
- Trigger: dark theme, any confirm dialog or "Delete account".
- Impact: white text on #ff6b62 is about 2.8:1 (below 4.5:1).
- Confidence: high
- Fix idea: use `text-on-ink` or a darker red fill.

### [low] Sidebar dock: after a touch, keyboard Enter on a nav link does nothing
- Where: apps/web/src/components/MagnifyingDock.tsx:108, :120, :146
- Trigger: tablet with keyboard: tap a rail item, then Tab to another and press Enter.
- Impact: `chose` stays true until the next pointerdown, so the click is `preventDefault`ed.
- Confidence: medium
- Fix idea: reset `chose` in the click handler (or in onKeyDown).

## Checked, no finding
XSS: no user content reaches `dangerouslySetInnerHTML` or an `href` (only the static theme script); `safeNext` blocks open redirects.
CSP/headers: `unsafe-inline` is a documented, accepted choice; frame, nosniff, referrer, object-src and base-uri are set.
