# web-dashboard: web /dashboard page, everything it renders, add-expense / settle-up entry points, client API calls

### [high] Expenses and payments rejected or queued from the dashboard are invisible there
- Where: apps/web/src/components/PendingWrites.tsx:39; apps/web/src/views/DashboardView.tsx:99; SettleUpModal.tsx:89-95; AddExpenseModal.tsx:52-57; packages/api-client/src/react/offline.ts:98 (`watchConflicts`, STALE_EDIT only)
- Trigger: on /dashboard, add an expense (no receipt) or record a payment. The modal closes and toasts "Added X" / "Payment recorded" at once; the server then rejects it (422 OVERPAYMENT / not eligible, 409, 400, or retries run out). Or do the same offline.
- Impact: the dashboard only lists queued comments and has no expense list, and `watchConflicts` only toasts STALE_EDIT. The failure is silent, balances stay unchanged, and the user believes it was recorded. Offline, nothing shows as "Waiting to sync", which invites recording it a second time.
- Confidence: high
- Fix idea: toast every failed queued write globally (or list failed/queued expense and payment writes in PendingWrites on the dashboard, with retry and dismiss).

### [high] Adding a person while toggling another chip leaves a hidden participant who is still charged
- Where: apps/web/src/components/ComposerContext.tsx:31-38 and :71; ExpenseComposer.tsx:63-71
- Trigger: New expense, no group. Press Add under "+ Add person", and while the request is in flight tap friend chip B. The `onSuccess` captured at submit time calls the old `toggleFriend`, which runs `setFriendIds([...oldFriendIds, newId])` (B is lost) while `setForm` uses the functional form (B stays in `people`/`included`).
- Impact: B's chip is unselected and B is missing from the payer and split lists, but the saved equal split still charges B.
- Confidence: high
- Fix idea: use `setFriendIds((ids) => ...)` and derive on/off from the current value.

### [medium] Offline (or after one failed load), "Add expense" stays on a skeleton
- Where: apps/web/src/components/AddExpenseModal.tsx:28, :46, :73-83
- Trigger: the modal needs `/friends`, which nothing on the dashboard fetches (sidebar uses /balances and /groups). A user who has not opened the Friends page or the composer in this cache goes offline and clicks Add expense. Same if /friends or /groups returns 500 with no cache.
- Impact: endless skeleton with no error or retry, although the offline banner says new expenses will sync.
- Confidence: high
- Fix idea: show ErrorState/offline text for friends/groups errors or paused fetches, and fetch friends in the app shell.

### [medium] Settle up has no error or offline state
- Where: apps/web/src/components/SettleUpModal.tsx:54, :99-100
- Trigger: dashboard, Settle up (picker) or a rail "Settle" button, for a friend whose detail isn't cached while offline; or GET /friends/:id (or /balances) returns 500/404.
- Impact: `loading` is true while `!friend.data`, and `.error` is never read, so the skeleton never ends.
- Confidence: high
- Fix idea: render ErrorState with retry when friend/group/balances has an error or a paused fetch and no data.

### [medium] A failed background refetch replaces cached balances with "Something went wrong"
- Where: apps/web/src/views/DashboardView.tsx:100
- Trigger: cached balances exist, then any refetch of /balances fails (500, 429, server unreachable while the browser is online), e.g. on tab focus or a live-sync ping.
- Impact: `q.error` is checked before `q.data`, so the hero shows an error while the friend list below still shows the cached balances.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [medium] "Discard this expense?" after the expense was already saved
- Where: apps/web/src/components/AddExpenseModal.tsx:42-45 and :58-70
- Trigger: add an expense with a receipt; the create succeeds and the upload fails (or the create is still retrying). Press Cancel or close and accept "Discard this expense? What you typed will be lost."
- Impact: the expense exists (or the in-flight create still lands) and counts in balances, but the user was told it was discarded. The error shown does not say the expense was saved.
- Confidence: high
- Fix idea: once `mine` is set, say "Expense saved, receipt not attached" and change the close prompt.

### [medium] Friend or group creation made offline is paused, then runs after the user cancelled
- Where: packages/api-client/src/react/mutations.ts:115-117 (`useNamed`, default networkMode "online"); apps/web/src/components/NewGroupDialog.tsx:30; AddFriendDialog.tsx:22; ComposerContext.tsx:31-38
- Trigger: offline, press "Create group" or "Add friend". The button spins; Cancel; try again; reconnect.
- Impact: every paused attempt runs on reconnect: duplicate groups (no client id), or friend invites the user cancelled.
- Confidence: high
- Fix idea: disable these submits offline with a message, or set `networkMode: "always"` so they fail at once.

### [medium] Recent activity says "You added someone to <group>"
- Where: apps/web/src/components/DashboardRail.tsx:64
- Trigger: any `member_added` / `member_removed` activity. The server payload is only `{ userId }` (apps/web/src/server/features/Groups/membersService.ts:36, :66) and the rail passes no `userName` callback to `activityText`, unlike ActivityView.tsx:48.
- Impact: the person is shown as "someone" on the dashboard.
- Confidence: high
- Fix idea: pass the same `userName` lookup ActivityView uses.

### [low] Creating the first group or friend from the empty state can skip navigation or the toast
- Where: apps/web/src/views/DashboardView.tsx:33-42; NewGroupDialog.tsx:33; AddFriendDialog.tsx:25
- Trigger: empty Groups tab, "Start a group". The mutation's `after` awaits invalidation; if /balances refetches first, RowList re-renders with rows and unmounts the dialog before the per-call `onSuccess` runs, which React Query then drops.
- Impact: no redirect to the new group (or no "X added" toast for a friend).
- Confidence: medium
- Fix idea: render the dialog outside the empty/list branches.

### [low] Header Settle up is disabled while group debts exist
- Where: apps/web/src/views/DashboardView.tsx:80 and :92; SettleUpModal.tsx:61
- Trigger: friend owes you 10 in group A and you owe them 10 in group B (same currency). Totals are zero.
- Impact: button says "Nothing to settle" and the picker omits the friend, although both group debts are open on the Groups tab.
- Confidence: high
- Fix idea: also enable when any group balance is non-zero, and offer those friends in the picker.

### [low] Recent activity shows "Nothing yet." when the request failed
- Where: apps/web/src/components/DashboardRail.tsx:20, :54-57
- Trigger: GET /activity errors with no cached page.
- Impact: an error is presented as an empty history.
- Confidence: high
- Fix idea: handle `activity.error` before the empty case.

### [low] Dashboard rows are ordered by comparing minor units across currencies
- Where: apps/web/src/views/DashboardView.tsx:26, :31 (`lead` / `sortBalances`)
- Trigger: one friend owes JPY 500 and another USD 400.00 or USD 4.00: the order depends on raw minor units and on whichever currency code sorts first for each friend.
- Impact: "largest first" ordering is wrong with mixed currencies (display order only).
- Confidence: high
- Fix idea: convert with the FX rates already loaded before sorting.

### [low] Browser or Android Back discards a half-filled expense without asking
- Where: apps/web/src/components/Overlays.tsx:26; AddExpenseModal.tsx:42-45
- Trigger: type into Add expense, then use Back / swipe-back.
- Impact: `?add` leaves the URL, the modal unmounts and the draft is lost; the confirm only covers Esc, overlay, swipe down, close and Cancel.
- Confidence: high
- Fix idea: keep the draft (sessionStorage) or intercept popstate while dirty.

### [low] A friend sees "<Name> added <their own name> as a friend"
- Where: packages/core/src/activity.ts:38; apps/web/src/server/features/Friends/friendsService.ts:38; shown by apps/web/src/components/DashboardRail.tsx:64
- Trigger: Alice adds Bob. The activity payload names Bob and is visible to both; Bob's rail reads "Alice added Bob as a friend".
- Impact: the viewer is named in the third person instead of "you".
- Confidence: high
- Fix idea: use "you" when `payload.userId === meId`.
