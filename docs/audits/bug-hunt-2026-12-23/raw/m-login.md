# m-login: Mobile login route (apps/mobile/src/app/(auth)/login.tsx and dependencies)

All findings traced by reading code; none reproduced on a device. `AuthForm` = apps/mobile/src/features/auth/AuthForm.tsx.

### [high] A failed "Send a new code" shows no error at all, and a rate-limited resend silently disables "Sign in"
- Where: AuthForm:28, :31-41, :44, :64, :98
- Trigger: on the code step, tap "Send a new code" when it fails (offline server, 500, or 429 on the 6th send in an hour). `send()` calls `verify.reset()`, the failure lands on `start.error`, but the Code input only shows an error `if m.error` and `m` is `verify` there.
- Impact: nothing is shown. On 429 `lockedUntil` also disables "Sign in" for up to an hour, although verify is not limited and the previously mailed code is still valid. Backlog A-10 lists "login lock and resend errors" as fixed; the comment at :30 says resend errors must show, and they do not.
- Confidence: high
- Fix idea: pass `error={err ? msg : undefined}` to the Code input, and lock only the action that was limited (verify error locks Sign in, start error locks resend/Continue).

### [medium] Signing back in after a week away wipes unsent offline writes
- Where: packages/api-client/src/react/offline.ts:243-245; packages/api-client/src/react/mutations.ts:19-24
- Trigger: add an expense offline, leave the app unused for more than 7 days (or update to a new CACHE_VERSION), session dead on return. `restoreClient` keeps the queued mutations but drops all queries including `me`; the replay gets 401 and signs out; on sign-in `prev` is undefined, so `prev !== r.user.id` and `qc.clear()` runs.
- Impact: the unsent expense or payment is deleted silently, even for the same person. B-04's fix does not cover this path.
- Confidence: high
- Fix idea: keep the `me` query (or persist the owner's user id) through a stale restore.

### [medium] Offline, Continue / Sign in / Send a new code just spin with no message
- Where: packages/api-client/src/react/offline.ts:19-28 (only `queries` set `networkMode`); packages/api-client/src/react/mutations.ts:43-44; AuthForm:64
- Trigger: airplane mode, tap Continue. The mutation keeps the default `networkMode: "online"`, so it is paused, never fetches and never errors.
- Impact: endless spinner; "Can't reach the server. Check your connection." never appears. The paused request is also still sent on reconnect (mailing a code the user may no longer want).
- Confidence: high
- Fix idea: give authStart and verifyCode `networkMode: "always"` so they fail at once with NetworkError.

### [low] Editing the email while Continue is loading attaches the code step to the wrong address
- Where: AuthForm:26, :47, :93-94
- Trigger: tap Continue for a@x.com, change the field to b@x.com before the response arrives (the input stays editable).
- Impact: the screen says "We sent a 6-digit code to b@x.com" although it went to a@x.com; verify fails, counts against b@x.com's daily wrong-code cap, and `newUser` belongs to the other address.
- Confidence: high
- Fix idea: store the address in `sent` (`setSent({ ...r, email })`) and use it for display, verify and resend.

### [low] Tapping resend or "Use a different email" while sign-in is in flight loses the sign-in
- Where: AuthForm:44, :54, :66, :80
- Trigger: on a slow network tap "Sign in", then "Send a new code" or back before it returns. `verify.reset()` detaches the observer, so the per-call `onSuccess` that calls `auth.signIn(r.token)` never runs.
- Impact: the server consumed the code and created the session (and account), the hook-level `signedIn` updates the cache, but the token is never stored; the user stays on login.
- Confidence: medium (relies on TanStack skipping `mutate` callbacks after reset)
- Fix idea: disable back and resend while `verify.isPending`.

### [low] A first-step rate limit also blocks a different email, and the keyboard key bypasses the lock
- Where: AuthForm:31-41, :64, :94, :99
- Trigger: get 429 on Continue for one address (limit is per address), then type another. `start.error` stays set, so Continue stays disabled up to an hour. Pressing the keyboard's done key submits anyway, because `onSubmitEditing` checks `valid` but not `lockedUntil`.
- Impact: a user who fixes a typo looks locked out; where the lock is meant to apply, it can be bypassed from the keyboard.
- Confidence: high
- Fix idea: `start.reset()` when the email changes, and include `!lockedUntil` in `valid`.

### [low] Name field has no length limit and its server rejection shows under Code as "Invalid request"
- Where: AuthForm:49, :101; packages/validator/src/common.ts:44-45
- Trigger: new user pastes a name over 100 characters (or one with a bidi control character) and taps Create account.
- Impact: 400 "Invalid request" appears under the Code input, so the user thinks the code is wrong.
- Confidence: high
- Fix idea: validate with the shared `Name` schema, set `maxLength={100}`, show the error on the name field.

### [low] Android back on the code step leaves the app instead of returning to the email step
- Where: AuthForm:24, :80; apps/mobile/src/app/(auth)/login.tsx:3-4
- Trigger: on "Check your email", press hardware back or use the back gesture.
- Impact: the step is component state with no `BackHandler`, and login is the root screen, so the app is backgrounded.
- Confidence: medium
- Fix idea: `BackHandler` listener while `sent` is set that does the same reset as "Use a different email".

## Checked, nothing found
Token storage in SecureStore with `allowBackup: false`; splash cannot stick on a SecureStore read failure; `Stack.Protected` redirects; signed-out join-link replay; server code issue/consume/attempt caps and session hashing; dark-mode colours on the login screen; delete-account notice hand-off.
