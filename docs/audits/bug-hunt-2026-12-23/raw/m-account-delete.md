# m-account-delete: Mobile account deletion route (apps/mobile/src/app/account/delete.tsx)

Paths: Screen = apps/mobile/src/features/account/DeleteAccountScreen.tsx

### [medium] No way to request a new code, although the error says "Send a new one"
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:50-57; apps/mobile/src/features/account/deleteAccount.ts:10
- Trigger: send a code, then type it wrong 5 times, let it expire (10 minutes) or never receive the email.
- Impact: the send button disappears after the first success. The field clears and shows "That code is wrong or has expired. Send a new one." with no control to do it; the user must leave and reopen the screen. Web has a resend button (apps/web/src/views/DeleteAccountDialog.tsx:60-64).
- Confidence: high
- Fix idea: add the web's "Send a new code" action (`del.reset(); setCode(""); send.mutate({ email })`).

### [medium] Offline, the deletion is silently held and runs later, even after the user leaves the screen
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:27-30; packages/api-client/src/react/offline.ts:23-31 (`offlineFirst` is set for queries only)
- Trigger: get a code, lose the connection, confirm "Delete". The mutation is paused (default `networkMode: "online"`), the button spins with no offline message, the user presses back assuming it failed, and the connection returns while the code is still valid.
- Impact: the account is irreversibly deleted after the user abandoned the action. The per-call `onSuccess` is dropped with the unmounted screen, so there is no sign-out or notice. The send-code button also spins forever offline with no message.
- Confidence: high
- Fix idea: give `deleteAccount` (and `authStart`) `networkMode: "always"` so they fail at once with the existing "Can't reach the server" error.

### [low] Going back while the delete is in flight skips sign-out and the notice
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:27-30; packages/api-client/src/react/mutations.ts:47
- Trigger: confirm on a slow network, then press header or hardware back before the response.
- Impact: React Query drops `mutate()` callbacks on unmount, so `signOut(DELETED_NOTICE)` never runs. The hook-level `qc.clear()` still runs, leaving the app "signed in" with a dead token and an empty cache until some request 401s; login then shows no "Your account was deleted." notice.
- Confidence: high
- Fix idea: `await del.mutateAsync()` then `signOut`, or move the sign-out to a hook-level callback.

### [low] Keyboard "Done" can submit a second delete while the first is pending
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:31-33, 56
- Trigger: confirm, then focus the code field again and press Done before the response. `submit` checks only the code length, not `del.isPending` (the footer button is disabled, this path is not).
- Impact: a second DELETE is sent and the first call's `onSuccess` is discarded by the observer. If the second returns `INVALID_CODE` (code already used by the first), a deleted account shows "wrong or has expired" and is not signed out by this screen.
- Confidence: high for the double send, medium for the resulting state
- Fix idea: `if (del.isPending) return;` in `submit`.

### [low] A lost response ends in a silent logout that keeps the deleted account's cached data
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:27-30; apps/mobile/src/state/AuthProvider.tsx:31-36; apps/mobile/src/app/_layout.tsx (`Api`, `signOut(undefined, true)`)
- Trigger: the server commits the deletion but the response is lost (network drop or 30 s timeout). The screen says "Can't reach the server"; the next request gets 401.
- Impact: `signOut(undefined, true)` treats it as an expired session: no deletion notice, and the persisted cache (name, email, balances, queued writes) stays on the device until another sign-in.
- Confidence: high
- Fix idea: when `del` fails with `UNAUTHENTICATED` after a network error, or on 401 from this screen, call the full `signOut`.

### [low] "See balances" stacks a second copy of the tabs
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:47
- Trigger: get `BALANCES_NOT_SETTLED`, tap "See balances", then press Android back.
- Impact: `router.replace("/")` replaces only the delete screen with a new tabs screen above the existing one, so back returns to the old Account tab instead of leaving the app. Same class as fixed U-13.
- Confidence: medium (navigator behaviour not run)
- Fix idea: `router.dismissTo("/")`.

### [low] Email is captured once, so the send button can stay disabled
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:22, 52
- Trigger: the screen mounts before `me` is available, for example a `splitguys://account/delete` deep link on a cold start before the persisted cache is restored.
- Impact: `email` stays undefined after `me` loads and "Email me a confirmation code" stays disabled, with no explanation, until the screen is reopened.
- Confidence: medium
- Fix idea: read `me.data?.email` each render and keep the last defined value in a ref.
