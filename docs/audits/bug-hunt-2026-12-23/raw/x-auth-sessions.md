# x-auth-sessions: cross-cutting auth and sessions

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise (working tree as of 2026-12-23).
Findings 2 to 5 overlap with api-auth-verify.md and api-auth-logout.md: count them once. Line numbers were rechecked here.

### [critical] Mobile: signing back in after an expired session bounces straight to login again (login loop)
- Where: packages/api-client/src/react/mutations.ts:26 (`resendUnauthorized` runs inside the verify mutation's `onSuccess`); apps/mobile/src/features/auth/AuthForm.tsx:54 (token stored only in the later per-call `onSuccess`); packages/api-client/src/client.ts:60,90; apps/mobile/src/app/_layout.tsx:80; apps/mobile/src/state/AuthProvider.tsx:32
- Trigger: the session expires (30 days) or is revoked while a queueable write (expense, edit, delete, payment, comment) gets a 401. The user signs in again as the same person without the app having been restarted. The resent write calls `getToken()` before `signIn` has stored the new token, goes out with no Authorization header, gets 401, and `onUnauthorized` -> `signOut(undefined, true)` clears the NEW token.
- Impact: the user is thrown back to the login screen right after entering a valid code. The write is failed with 401 again and is kept, so the next sign-in repeats it. The `me` entry is re-set on each sign-in, so it can be persisted and the loop can survive restarts until app storage is cleared.
- Confidence: high for the ordering and the cleared token (reproduced with the real api-client and React Query code and a fake token store: /private/tmp/claude-501/s/167289024468/scratchpad/xauth/order.test.ts, final stored token = null); not run on a device; medium for surviving restarts
- Fix idea: store the token before the resend runs (e.g. a hook-level `onSuccess` that awaits `tokenStore.set` before `signedIn`), and have `onUnauthorized` ignore a 401 whose request did not carry the current token.

### [high] Signing back in as the same person can silently drop queued offline writes
- Where: packages/api-client/src/react/mutations.ts:22-24; packages/api-client/src/react/offline.ts:252 (only `success` queries are persisted)
- Trigger: writes are queued; the session expires; the `me` refetch returns 401, so `me` is in `error` state and is not persisted. The app is restarted (web: the `location.replace('/login')` reload in apps/web/src/lib/api.ts:12) before sign-in. `prev` is undefined, so `qc.clear()` runs.
- Impact: unsynced expenses and payments are deleted without warning, although the code and docs promise they survive re-login.
- Confidence: medium (traced; depends on the persister saving after the `me` error)
- Fix idea: persist the owner's user id next to the queue instead of inferring it from the `me` query.

### [medium] A queued write that is between retries survives sign-out and can be sent as the next user
- Where: packages/api-client/src/react/offline.ts:81-84; packages/api-client/src/react/mutations.ts:45; apps/mobile/src/state/AuthProvider.tsx:34; packages/api-client/src/client.ts:60
- Trigger: A's write gets 429, 500/502/503/504 or a network error and is sleeping before a retry. A signs out; B signs in before the retry fires. `MutationCache.clear()` does not cancel a running retryer, and `canRun` is true once the scopes map is emptied; the token or cookie is read per request.
- Impact: A's create, delete or payment runs as B wherever B has permission (for example a shared group).
- Confidence: medium (traced through app and query-core code; not run)
- Fix idea: bump a session epoch on sign-out and check it in `retry` and `mutationFn`.

### [medium] Web sign-out while offline is queued silently and runs later, wiping newer offline work
- Where: apps/web/src/views/AccountView.tsx:56; packages/api-client/src/react/mutations.ts:45 (no `networkMode`, so the mutation defaults to `online`; offline.ts:29 covers queries only)
- Trigger: offline, click Sign out. The mutation pauses: no error toast, the user stays signed in and adds expenses. On reconnect the logout runs alongside the queued writes and `qc.clear()` deletes any not yet sent.
- Impact: data loss and a sign-out long after the click. No warning, because nothing was waiting at click time.
- Confidence: high for the pause and later run; medium for which writes are lost
- Fix idea: `networkMode: "always"` on logout.

### [low] Web sign-out with an already-dead session keeps cached data and shows a false error
- Where: apps/web/src/views/AccountView.tsx:56; packages/api-client/src/react/mutations.ts:45; apps/web/src/lib/api.ts:12
- Trigger: the session has expired or been revoked; click Sign out. 401 -> redirect to /login plus the toast "Couldn't sign out"; `qc.clear()` never runs.
- Impact: name, email, expenses and balances stay in `localStorage` after an explicit sign-out.
- Confidence: high
- Fix idea: treat `UNAUTHENTICATED` from logout as success.

### [low] Web account deletion can leave the deleted account's data in localStorage
- Where: apps/web/src/views/DeleteAccountDialog.tsx:45 (`leaveTo` full reload right after success); packages/api-client/src/react/offline.ts:237 (1 s throttled persister); packages/api-client/src/react/mutations.ts:47. Mobile removes the key explicitly (apps/mobile/src/state/AuthProvider.tsx:34); web never does.
- Trigger: the delete request returns within 1 s of the previous cache save (the one triggered by starting it). The save that follows `qc.clear()` is still waiting on its timer when the page unloads. The landing page then restores the old cache (Providers is in the root layout).
- Impact: name, email and expense history of a deleted account remain in the browser.
- Confidence: medium (timing traced, not run in a browser)
- Fix idea: `localStorage.removeItem(CACHE_KEY)` before `leaveTo` and after logout.

### [low] A second web tab can restore the previous user's cache and queued writes after someone else signs in
- Where: apps/web/src/app/providers.tsx:11-18 (one in-memory client per tab, shared storage key, no `storage` event or BroadcastChannel)
- Trigger: tab 1 holds user A's cache with an unsent write. In tab 2, A signs out and B signs in. Tab 1 persists its whole client again (or resumes the write) while the shared cookie is now B's.
- Impact: A's data reappears in storage, and A's write can be sent as B.
- Confidence: low (needs an open second tab with unsent work)
- Fix idea: listen for a sign-out or user-change event across tabs and clear or reload.

## Checked, no issue
proxy.ts (presence check only; dead cookie cleared by the 401), session creation (32 random bytes, only the hash stored, expiry and `status='active'` enforced in one query), logout and deletion revocation, cookie flags (Secure follows APP_ORIGIN), Bearer precedence and the shared Bearer parser, Origin/CSRF check, route() ordering and error mapping, email-code attempts and rate limits (documented lock-out trade-off), Ably token scope, safeNext, service worker never caches /api, SecureStore token with allowBackup=false and https-only release API URL.
