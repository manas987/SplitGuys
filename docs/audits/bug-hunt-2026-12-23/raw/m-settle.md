# m-settle: mobile route apps/mobile/src/app/settle.tsx

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. Traced by reading code; not run on a device. Server-side overpay, simplified-group and locking problems reachable from this screen are in api-payments.md (and left-member debts in api-friends-userId.md) and are not counted here.

### [high] A payment the server rejects stays in the list for good: it can only be retried, never dismissed
- Where: apps/mobile/src/features/expenses/ExpenseRow.tsx:20,48 (failed row's only action is `retryWrite`); apps/mobile/src/ui/SyncStatus.tsx:50 (the only `dismissWrite` UI lists `kind === "comment"` only)
- Trigger: record a payment offline for a debt that someone else settles before you reconnect (422 OVERPAYMENT), or record the same debt twice (next finding).
- Impact: a phantom "Payment" row with "Couldn't save - tap to retry" (no reason shown) stays in the group/friend/all-expenses lists, persisted across restarts. Retry fails the same way. Swipe delete is disabled for pending rows. docs/architecture/offline-and-sync.md:43 says dismissing lives in the "Waiting to sync" box, but payments are not listed there. Same root cause as the web finding in web-group-detail.md.
- Confidence: high
- Fix idea: give failed rows a Dismiss action (confirm) calling `dismissWrite`, and show `p.failed`.

### [medium] Payments still waiting to sync are not taken off the debt, so it can be recorded twice
- Where: apps/mobile/src/features/settle/SettleScreen.tsx:33 (`debts` comes only from `group.data` / `friend.data`), :30 (new `draftId` per mount)
- Trigger: offline, record the full 500 owed, open Settle up again: it still shows Outstanding 500 and accepts another 500 as a different payment. Same online while the first is still retrying.
- Impact: nothing on this screen says a payment is pending. The second full payment is rejected on sync and becomes the stuck row above. Two partial payments the user thought were one are both recorded; simplified groups may accept more (api-payments.md).
- Confidence: high
- Fix idea: subtract pending payments (`usePendingWrites`) from the matching debt, or show them on this screen.

### [low] "Payment recorded" is shown before the server answers, and the screen's error and loading states can never appear
- Where: apps/mobile/src/features/settle/SettleScreen.tsx:50-51,99; packages/api-client/src/react/offline.ts (`useQueued.fire` calls `send`, which uses its own MutationObserver, not `m`)
- Trigger: online, record a payment the server rejects (debt paid on another device a moment earlier).
- Impact: toast says "Payment recorded" and the screen closes; the rejection only shows later as a failed list row. `pay.error` and `pay.isPending` are never set, so `settle-error` and the button spinner are dead code.
- Confidence: high
- Fix idea: when online await `mutateAsync` and show the error here (or word the toast "Saving payment"); delete the dead code.

### [low] With no cached data, a failed load says "You're all settled up" and offline spins forever
- Where: apps/mobile/src/features/settle/SettleScreen.tsx:33,38,74 (no `isError` or paused branch)
- Trigger: /settle reached without the group/friend already cached (e.g. an app-scheme deep link) and the query errors (404/500), giving `debts = []`; or offline, where the paused query stays `isPending`. The in-app entry points have the data cached, so this is an edge path.
- Impact: false "Nothing to settle. You're all settled up." with no error or retry; or an endless skeleton.
- Confidence: high for the code path, low for how often it is reached
- Fix idea: show `ErrorState` with retry when the query has no data and has errored or is paused.

## Checked, no finding
paymentBody / settleAmount / parseMoney (bigint, decimals, > 0, <= owed), sanitizeAmountInput, friendSettleDebts and groupSettleDebts direction and simplify flag (matches the server cap's inputs), live amounts and "already settled" after selection, double tap (ref + draftId), local-date handling and DateSheet, keyboard (KeyboardAvoidingView, footer, persistTaps), theme colours in the screen, sheet and UI kit pieces used, close button.
