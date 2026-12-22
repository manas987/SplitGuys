# api-auth-logout: POST /api/auth/logout (route, server code, and the web/mobile callers)

Server side (`route` -> CSRF -> `resolveUser` -> `DELETE FROM sessions` by token hash -> 204 + clearing cookie) has no defect found. The findings are in the sign-out flow that calls it.

### [medium] A queued write that is mid-retry survives sign-out and can be sent as the next user
- Where: packages/api-client/src/react/mutations.ts:45 (`qc.clear()`), packages/api-client/src/react/offline.ts:76-80 (retry policy); apps/mobile/src/state/AuthProvider.tsx:34 (same `queryClient.clear()`)
- Trigger: user A adds an expense; the server answers 429 (Retry-After can be most of an hour) or 500/503, or the network fails, so the mutation is sleeping between retries. A signs out and accepts the "will be lost" warning. User B signs in in the same tab / on the same phone before the next retry.
- Impact: `MutationCache.clear()` does not cancel running mutations (query-core 5.108.7 mutationCache.ts: "Mutations that are already running continue to execute"; `canRun` is true once the scopes map is empty). The retry fires with B's cookie/token (`getToken` is read per request), so A's create/delete/payment is executed as B whenever the server's permission checks allow it (e.g. shared group). This breaks the documented rule that queued writes are never sent as someone else. With nobody signed in, the retry just gets a 401.
- Confidence: medium (traced through app and library code; not run)
- Fix idea: record the owner's user id when the write is queued and make `mutationFn`/`retry` abort if it no longer matches (or bump a session epoch on sign-out that the retry predicate checks).

### [medium] Web "Sign out" while offline is silently queued, then runs later and wipes newer offline work
- Where: apps/web/src/views/AccountView.tsx:53-57; packages/api-client/src/react/mutations.ts:45,121 (no `networkMode`; queryDefaults at offline.ts:21 sets it for queries only, so mutations default to "online")
- Trigger: web, offline, click Sign out. The mutation is paused: `onError` ("Couldn't sign out...") never fires and the button just stays disabled. The user navigates on and adds expenses offline (nothing was waiting at click time, so no warning was shown). Connection returns.
- Impact: `resumePausedMutations` runs the unscoped logout in parallel with the queued writes; its success revokes the session and `qc.clear()` deletes the writes that have not gone out yet (the others can 401). Data loss, and a sign-out long after the user gave up on it.
- Confidence: high for the pause and later replay; medium for which queued writes are lost (race)
- Fix idea: give the logout mutation `networkMode: "always"` so it fails at once offline and the existing toast shows.

### [low] Web sign-out with an already-dead session keeps the user's cached data and shows a false error
- Where: apps/web/src/views/AccountView.tsx:56; apps/web/src/lib/api.ts:5-11; packages/api-client/src/react/mutations.ts:45 (`qc.clear()` only on success)
- Trigger: the session expired or was revoked (30 days, or account/session removed) while the tab shows cached data; click Sign out. The API returns 401 and clears the cookie.
- Impact: `onUnauthorized` sends the browser to `/login?next=/account` and `onError` toasts "Couldn't sign out. Check your connection and try again." although the user is signed out. `qc.clear()` never runs, so name, email, expenses and balances stay in `localStorage` (`splitguys-cache`) after an explicit sign-out, e.g. on a shared computer.
- Confidence: high
- Fix idea: in the logout mutation treat `UNAUTHENTICATED` as success (clear the cache and go to /login).

## Checked, no issue
CSRF (cookie without Origin, foreign Origin, Bearer skip), Bearer-over-cookie precedence, only the current session revoked, hashed lookup and parameterised SQL, dead-cookie 401 clears the cookie, cookie clear flags match set flags, no body/params to validate, 500 path leaks nothing, mobile 3 s race then local sign-out (best effort, deliberate), mobile removal of the persisted cache.
