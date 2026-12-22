# web-login: apps/web/src/app/(auth)/login/page.tsx (LoginView -> AuthForm, client API calls, redirects)

Open redirect check: `safeNext` (apps/web/src/lib/format.ts:25-35) rejects absolute, protocol-relative, backslash, tab/newline and dot-segment forms. No open redirect found.

### [medium] Signing in again can silently delete unsent offline writes of the same user
- Where: packages/api-client/src/react/mutations.ts:24-30 (`signedIn`), packages/api-client/src/react/offline.ts:253-259 (`restoreClient`), offline.ts:266 (only `success` queries are persisted)
- Trigger: add an expense offline, close the tab, return after the 30-day session/cookie has expired. proxy sends you to /login; the restored cache is older than a week, so queries (including `me`) are dropped while mutations are kept. You sign in as the same person: `prev` is undefined, so `qc.clear()` runs. The same can happen with a fresh cache if the `me` refetch got 401 (status `error`) and the persister wrote before the redirect.
- Impact: queued or 401-failed expenses, payments and comments vanish with no message. This defeats the B-04 fix ("survive signing back in as the same person").
- Confidence: medium (traced in code, not run; the fresh-cache variant depends on persister timing)
- Fix idea: store the owner's user id in its own storage key (or in the persisted buster/meta) and compare against that, not against the cached `me` query.

### [medium] Offline, Continue / Sign in spins forever with no message
- Where: apps/web/src/views/AuthForm.tsx:105, packages/api-client/src/react/mutations.ts:113-116 (no `networkMode`; apps/web/src/app/providers.tsx:25 sets onlineManager offline)
- Trigger: browser is offline, press Continue (or Sign in, or "Send a new code").
- Impact: React Query pauses the mutation (default `networkMode: "online"`): endless spinner, and "Couldn't reach the server" is never shown. A paused verify still fires on reconnect even after "Use a different email" (`reset()` does not cancel it), setting a session with no redirect.
- Confidence: high
- Fix idea: `networkMode: "always"` for authStart/verifyCode so they fail as NetworkError.

### [low] Editing the email while the code request is in flight shows and verifies the wrong address
- Where: apps/web/src/views/AuthForm.tsx:42, 49, 86-88
- Trigger: submit a@x.com on a slow network, change the field to b@x.com before the response arrives (the input stays enabled).
- Impact: "We sent a 6-digit code to b@x.com" although it went to a@x.com; verify sends b@x.com and always fails; `newUser` belongs to the other address.
- Confidence: high
- Fix idea: keep the address in `sent` (`setSent({ ...data, email: v.email })`) and use it from step 2 on.

### [low] "Use a different email" / "Send a new code" during an in-flight verify drops the redirect
- Where: apps/web/src/views/AuthForm.tsx:44-48, 68, 110
- Trigger: press Sign in, then either button before the response (neither is disabled by `verify.isPending`).
- Impact: `verify.reset()` detaches the per-call `onSuccess`; the server still signs you in (cookie set, cache swapped) but the form stays put. A resend in that window can also mail a fresh code for an already signed-in user.
- Confidence: high
- Fix idea: disable both buttons while `verify.isPending`.

### [low] A signed-in user loses ?next= ("Sign in to delete" lands on the dashboard)
- Where: apps/web/src/proxy.ts:15; link at apps/web/src/views/DeleteAccountInfoView.tsx:24
- Trigger: while signed in, open /delete-account and press "Sign in to delete" (/login?next=%2Faccount).
- Impact: redirected to /dashboard instead of /account. Likewise an invite link /login?email=other@x.com silently opens the current account.
- Confidence: high
- Fix idea: in proxy, redirect signed-in /login to the same-origin-validated `next` (reuse `safeNext`).

### [low] Pasting a code with a space or leading whitespace loses digits
- Where: apps/web/src/views/AuthForm.tsx:92-93
- Trigger: paste "123 456" or " 123456". `maxLength={6}` truncates the raw paste before `replace(/\D/g, "")` runs.
- Impact: field holds "12345"; user gets "Enter the 6-digit code."
- Confidence: high
- Fix idea: drop `maxLength` and `.replace(/\D/g, "").slice(0, 6)`.

### [low] Resend gives no confirmation
- Where: apps/web/src/views/AuthForm.tsx:108-113
- Trigger: press "Send a new code" and it succeeds.
- Impact: nothing visibly changes, so users press again and burn the 5-per-hour per-email cap; the disabled state has no styling either.
- Confidence: high
- Fix idea: show "New code sent" (toast or inline) on resend success.

### [low] Rate-limit wait text reads "in 1440 minutes" / "in 1 minutes"
- Where: apps/web/src/views/AuthForm.tsx:18-19
- Trigger: 10 wrong codes in a day (Retry-After about 86400), or Retry-After of exactly 60.
- Impact: awkward, hard-to-read message.
- Confidence: high
- Fix idea: add an hours branch and singular forms.
