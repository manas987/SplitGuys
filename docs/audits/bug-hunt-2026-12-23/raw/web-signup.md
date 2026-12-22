# web-signup: apps/web/src/app/(auth)/signup/page.tsx and what it leads to

`/signup` renders nothing: it calls `redirect("/login")`, so the sign-up, name capture and invited-account claiming live in `views/AuthForm.tsx` plus `/api/auth/start` and `/api/auth/verify`. Findings 2-6 will likely overlap with web-login.

### [medium] Signing back in as the same person can silently delete queued offline writes
- Where: packages/api-client/src/react/mutations.ts:20-27 (`signedIn`); packages/api-client/src/react/offline.ts:243-245 (stale restore drops all queries, keeps writes), :252 (only `success` queries are persisted)
- Trigger: add an expense offline, come back more than 7 days later (or after a CACHE_VERSION bump) with an expired session. `restoreClient` returns `queries: []` but keeps the mutations; on /login they replay and fail with 401; the same email signs in. `prev = getQueryData(keys.me())?.id` is undefined, so `qc.clear()` runs.
- Impact: the unsent expenses, payments and comments are erased with no warning. This contradicts docs/architecture/offline-and-sync.md ("when the same user signs back in, signedIn re-sends them").
- Confidence: high for the stale-cache path (traced, not run). Medium that a 401 refetch of `me` (status `error`, so not persisted) causes the same within a week.
- Fix idea: persist the signed-in user id separately from the query cache (or in each queued write) and compare against that.

### [low] Email can be edited while the code is being requested, so the code screen shows the wrong address
- Where: apps/web/src/views/AuthForm.tsx:39 (`addr` derived live), :46 (`setSent` on success), :81-82 (email Input not disabled while `start.isPending`)
- Trigger: on a slow network press Continue with a@x.com, then keep typing before the response arrives (change it to a@x.co).
- Impact: "We sent a 6-digit code to a@x.co" although it went to a@x.com; every verify returns "wrong or expired" and counts against the other address's 10-per-day wrong-guess cap.
- Confidence: high
- Fix idea: store the address that was sent in `sent`, or make the input readOnly while pending.

### [low] "Send a new code" or "Use a different email" during a pending verify leaves a signed-in user on the form
- Where: apps/web/src/views/AuthForm.tsx:44 (`verify.reset()` on resend), :70 (same on back), :57 (per-call `onSuccess: router.replace(next)`), :105 (resend disabled only by `start.isPending`)
- Trigger: submit the right code, then click resend or back before the response arrives.
- Impact: the server sets the session cookie, but the reset observer never fires `router.replace`, so the page stays on the sign-in form (and resend mails a needless code).
- Confidence: medium
- Fix idea: disable both buttons while `verify.isPending`.

### [low] `/signup` drops the query string
- Where: apps/web/src/app/(auth)/signup/page.tsx:5 (`redirect("/login")`)
- Trigger: an old or hand-typed `/signup?email=a@x.com` or `/signup?next=/join/<code>`.
- Impact: the email is not prefilled and, after sign-in, the user lands on /dashboard instead of the target. No current code produces such links.
- Confidence: high (behaviour), low (real-world impact)
- Fix idea: forward `searchParams` to `/login`, or redirect in next.config, which keeps the query.

### [low] Daily lockout message reads "Try again in 1440 minutes"
- Where: apps/web/src/views/AuthForm.tsx:16-17 (`wait`); apps/web/src/server/features/EmailAuth/handlers.ts:19, :44
- Trigger: 10 wrong codes for one email, so `code-fail:<email>` returns Retry-After near 86400.
- Impact: hard-to-read wait time; also "in 1 seconds" at the low end.
- Confidence: high
- Fix idea: add an hours branch.

### [low] NAME_REQUIRED can appear with no name field to fill in
- Where: apps/web/src/views/AuthForm.tsx:40-41 (`newUser` fixed from the start response), :92 (name field only if `newUser`); apps/web/src/server/features/EmailAuth/emailAuthService.ts:59-62
- Trigger: `start` answered `newUser: false`, then the account stops being active before verify (deleted from another session, using a newer code that is then the one typed here).
- Impact: "Enter your name." with no name input; only resend or going back recovers. Very narrow.
- Confidence: low
- Fix idea: on NAME_REQUIRED set `sent.newUser` to true.

## Checked with no finding
`?next=` open-redirect handling (`safeNext`), signed-in redirect in proxy.ts, CSRF check, cookie flags, per-client and per-email rate limits, atomic code consumption and attempt counting, invited placeholder claim (keeps id, sets name only when invited), `?email=` invite prefill, double submit via Enter.
