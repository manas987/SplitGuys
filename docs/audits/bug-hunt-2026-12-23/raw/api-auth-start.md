# api-auth-start: POST /api/auth/start

### [medium] No app-wide or per-network cap on sign-in code mail: quota exhaustion and inbox bombing
- Where: apps/web/src/server/features/EmailAuth/handlers.ts:13-17,29-36; apps/web/src/server/http/route.ts:47-54
- Trigger: one IP posts `{email}` for 30 different addresses each hour (720/day); or `victim+1@x.com`, `victim+2@x.com` ... (same inbox, separate per-email keys). The client key is the full IP string, so rotating addresses inside an IPv6 /64 also removes the 30/h limit.
- Impact: arbitrary people are mailed, the Resend daily quota or sender reputation is burned, and then nobody can sign in. Invite mail has a global cap (mail/invite.ts GLOBAL_LIMIT); code mail has none.
- Confidence: high (no global key exists in this path); quota size depends on the Resend plan
- Fix idea: add a global `auth-code-all` daily limit plus a daily per-client cap, and key IPv6 clients by /64.

### [medium] A third party can keep a victim from signing in (or deleting their account)
- Where: apps/web/src/server/features/EmailAuth/handlers.ts:15-16,29-36; emailAuthService.ts:24-29
- Trigger: an attacker using 3 client IPs sends 5 starts each for victim@x.com (no auth needed). The 15/h per-email cap is then full, so the victim's own start gets 429. Each attacker start also overwrites `email_codes`, so a code the victim already received stops working. Even a single client can invalidate the victim's current code 5 times an hour.
- Impact: repeatable lockout of a chosen account, including the delete-account code, plus 15 unwanted mails an hour. The comment at handlers.ts:14 aims to stop exactly this, but it only holds for a single IP.
- Confidence: high
- Fix idea: reuse/keep the previous live code(s) instead of overwriting, so others' requests cannot kill a code (and exempt known devices or add a challenge before the per-email cap).

### [medium] Mobile: a failed "Send a new code" shows no message, and a rate-limited resend silently disables "Sign in"
- Where: apps/mobile/src/features/auth/AuthForm.tsx:31-46,70,106-111
- Trigger: on the code step, tap "Send a new code" while the server returns 500/429 or is unreachable. `err` picks up `start.error`, but both Inputs render it only when `m.error` is set, and `m` is `verify` on this step.
- Impact: nothing visible happens. On 429, `lockedUntil` also disables the Sign in button for the whole Retry-After (up to 1 h), with no explanation, although the code already in the inbox is still valid.
- Confidence: high
- Fix idea: render `msg` whenever `err` is set, and lock only the action that was limited (resend for start errors).

### [low] Mobile: an email-step rate limit keeps the button disabled after the email is changed
- Where: apps/mobile/src/features/auth/AuthForm.tsx:34-46,101
- Trigger: Continue with a@x.com returns 429 (per-email cap), then the user types b@x.com. `start.error` is never reset on edit, so `lockedUntil` stays set.
- Impact: a different, unlimited address cannot be used until the timer ends (up to 1 h) or the app restarts.
- Confidence: high
- Fix idea: call `start.reset()` in the email field's onChangeText.

### [low] Offline: Continue / Send code spins forever with no message, then sends later
- Where: packages/api-client/src/react/mutations.ts:43,120 (queryDefaults in offline.ts:24-33 sets networkMode for queries only); apps/web/src/views/AuthForm.tsx:92; apps/mobile/src/features/auth/AuthForm.tsx:70; DeleteAccountDialog.tsx / DeleteAccountScreen.tsx send buttons
- Trigger: device offline, press Continue. React Query's default mutation networkMode "online" pauses the mutation instead of failing it.
- Impact: endless spinner; the "Couldn't reach the server" text never appears. On reconnect the request fires, even if the user has since gone back or closed the dialog, and a code is mailed.
- Confidence: medium (from React Query semantics, not run)
- Fix idea: `networkMode: "always"` for the authStart (and verifyCode) mutations.

### [low] Editing the email while the code is being requested points the code step at the wrong address
- Where: apps/web/src/views/AuthForm.tsx:42,46-50,83; apps/mobile/src/features/auth/AuthForm.tsx:30,48-53,101
- Trigger: press Continue with a typo, correct the field during a slow (cold start) request. The field stays editable; on success the screen says "We sent a code to <new address>" and verify submits the new address.
- Impact: the user waits for a mail that went elsewhere; the code step cannot succeed until they go back or resend.
- Confidence: high
- Fix idea: store the submitted address in `sent` (from onSuccess variables) and use it for the code step, or make the field read-only while pending.

### [low] A failed code mail is reported as success and still costs quota
- Where: apps/web/src/server/features/EmailAuth/handlers.ts:33-36; mail/mail.ts:65-72
- Trigger: Resend answers 429 (its per-second or daily limit) or 5xx, or times out. The send runs after the response, is not retried, and is only logged.
- Impact: the UI says the code was sent; nothing arrives; the previous code is already overwritten, and each retry burns one of 5/h.
- Confidence: high
- Fix idea: retry once on 429/5xx, or await the send and return a 503 so the client can say so.

### [low] Web: a successful resend gives no feedback
- Where: apps/web/src/views/AuthForm.tsx:46-50,96-101
- Trigger: click "Send a new code" and it succeeds: the code field clears and the text is unchanged (mobile shows a "New code sent" toast).
- Impact: users click again, invalidating the mail in flight and reaching the 5/h limit.
- Confidence: high
- Fix idea: show the same "New code sent" toast.
