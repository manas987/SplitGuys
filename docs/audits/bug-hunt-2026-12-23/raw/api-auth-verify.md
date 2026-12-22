# api-auth-verify: POST /api/auth/verify

All paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [high] Signing back in as the same person can silently drop queued offline writes
- Where: packages/api-client/src/react/offline.ts:252 and packages/api-client/src/react/mutations.ts:22-26
- Trigger: writes are queued offline; the session then expires or is revoked. The `me` refetch gets 401, so the `me` query becomes status "error" (data kept in memory). `shouldDehydrateQuery` persists only "success" queries, so `me` is left out of storage. The app restarts before sign-in (mobile: app killed or closed on the login screen; web: the `location.replace('/login')` reload, if the throttled save ran before unload). The same user signs in: `prev` is undefined, so `prev !== r.user.id` and `qc.clear()` runs. The same happens after more than a week away, because `restoreClient` drops all queries (offline.ts, `queries: stale ? []`) while keeping mutations.
- Impact: the user's unsynced expenses, payments and comments are deleted with no message. This contradicts backlog A-05 ("same-user re-login resends writes that failed with 401") and the comment in `signedIn`.
- Confidence: high for the mechanism (checked with query-core 5.108.7: after a failed refetch the status is "error" and dehydrate drops the query); medium for the web reload timing.
- Fix idea: keep the owner's id independent of query status, e.g. persist any query that has data (`q.state.data !== undefined`), and do not let the stale branch drop `me`.

### [medium] Mobile: submitting twice from the keyboard and button throws away the successful session
- Where: apps/mobile/src/features/auth/AuthForm.tsx:50-55 and :99 (`onSubmitEditing={valid ? submit : undefined}` has no `isPending` guard)
- Trigger: on the code step, tap "Sign in" with the keyboard still open, then press the keyboard's Done key while the request is in flight. A second `verify.mutate` fires with the same code.
- Impact: the server consumes the code for request 1 and answers request 2 with INVALID_CODE. React Query runs per-call callbacks only for the latest `mutate`, so request 1's `auth.signIn(r.token)` never runs. The user stays on the login screen, sees "That code is wrong or has expired", the field is cleared, the code is spent, and one of the 10 daily wrong-guess slots is used.
- Confidence: medium (traced in code; not run on a device)
- Fix idea: `if (verify.isPending || start.isPending) return;` at the top of `submit`, or move `signIn` into a hook-level callback.

### [medium] Offline sign-in shows an endless spinner, and the paused request fires later
- Where: packages/api-client/src/react/offline.ts:23-32 (only `queries` set `networkMode`); apps/web/src/views/AuthForm.tsx:66-79; apps/mobile/src/features/auth/AuthForm.tsx:50-56
- Trigger: the device is offline and the user presses Continue or Sign in. Mutations default to `networkMode: "online"`, so `authStart`/`verifyCode` pause instead of failing.
- Impact: the button spins with no message ("Couldn't reach the server" is never reached). Going back ("Use a different email") only resets the observer; the paused mutation stays in the cache and runs on reconnect, mailing a code or verifying for an address the user abandoned. A verify sent that way runs `signedIn`, and on web also sets the session cookie, while the screen shows the email step.
- Confidence: high (pause confirmed with query-core; screens traced)
- Fix idea: set `networkMode: "always"` on the `authStart` and `verifyCode` mutations.

### [low] A database error after sign-in succeeds turns it into a 500 with the code already spent
- Where: apps/web/src/server/features/EmailAuth/handlers.ts:46-51
- Trigger: `svc.verify` commits (code consumed, account and session created), then `release(key)` fails (dropped connection; writes are not retried, db/client.ts). The catch block calls `release` again and rethrows.
- Impact: the user gets 500 and no cookie or token; retrying the same code gives INVALID_CODE, so they must request a new one.
- Confidence: high for the code path; rare in practice
- Fix idea: `await release(key).catch(() => {})`.

### [low] Concurrent right-code requests near the daily cap leave a phantom wrong guess and lock the email
- Where: apps/web/src/server/features/EmailAuth/handlers.ts:42-48, apps/web/src/server/security/rateLimit.ts:28
- Trigger: the email has 9 wrong guesses in the window. Two verify requests with the right code overlap: A reserves slot 10, B bumps the count to 11 and is rejected (never released). A succeeds and releases, leaving 10.
- Impact: the next sign-in or account-delete code check gets 429 for up to 24 h after only 9 wrong guesses. This contradicts "a right code doesn't count".
- Confidence: high (traced); narrow window
- Fix idea: have blocked reservations on this key not increment the count (cap at `limit`, decide `ok` from whether the row was updated).

### [low] Account names made only of invisible characters are accepted
- Where: packages/validator/src/common.ts:44-45
- Trigger: verify for a new or invited email with `name: "\u200B"` (also U+2060 or U+200E). `trim()` keeps these and the refine only rejects Cc and bidi overrides/isolates.
- Impact: a blank name is shown to other members in expenses, balances and activity; for an invited placeholder it replaces the readable name the inviter typed.
- Confidence: high
- Fix idea: also require at least one visible character, e.g. `/[\p{L}\p{N}\p{P}\p{S}]/u`.

### [low] Mobile shows name validation errors as "Invalid request" under the Code field
- Where: apps/mobile/src/features/auth/AuthForm.tsx:99-101
- Trigger: a new user types a name over 100 characters (the name input has no `maxLength`, unlike web) or pastes one with a bidi control character, then taps Create account.
- Impact: the server answers 400 VALIDATION_ERROR; the text "Invalid request" appears under Code and nothing says the name is the problem.
- Confidence: high
- Fix idea: add `maxLength={100}`, validate with `Name` client-side and show that error on the name input.
