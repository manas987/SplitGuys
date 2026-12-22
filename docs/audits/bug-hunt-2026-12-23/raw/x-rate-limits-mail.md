# x-rate-limits-mail: rate limiting and outbound email

All paths are under /Users/manaskushwaha/Desktop/projects/Splitwise/apps/web/src. All line numbers re-read after repo access was restored.

### [medium] No app-wide cap on sign-in code mail: quota exhaustion and inbox bombing
- Where: server/features/EmailAuth/handlers.ts:12-16,27-36; server/http/route.ts:48-55
- Trigger: one IP posts `/api/auth/start` for 30 different addresses each hour (720/day), or for `victim+1@x.com`, `victim+2@x.com` ... (one inbox, separate per-email keys). The client key is the full IP string, so rotating addresses inside an IPv6 /64 also removes the 30/h limit.
- Impact: strangers are mailed and the mail provider's quota or sender reputation is used up, after which nobody can sign in. Invite mail has an app-wide cap (mail/invite.ts:17), code mail has none. That 200/day invite cap draws on the same provider account.
- Confidence: high (no global key in this path); the quota size depends on the provider plan
- Fix idea: add a global daily `auth-code-all` cap and a daily per-client cap, and key IPv6 clients by /64.

### [medium] A third party can block a chosen person from signing in or deleting their account by requesting codes for them
- Where: server/features/EmailAuth/handlers.ts:15-16,28-34; server/features/EmailAuth/emailAuthService.ts:23-31
- Trigger: without auth, 3 client IPs send 5 starts each for victim@x.com. The 15/h per-email cap is full, so the victim's own start gets 429. Each of those starts also overwrites `email_codes`, so a code the victim already received stops working (one IP can do that 5 times an hour).
- Impact: repeatable lockout plus 15 unwanted mails an hour. The delete-account code goes through the same route. This is separate from the documented wrong-guess lockout; the comment at handlers.ts:14 claims one attacker cannot burn the victim's quota.
- Confidence: high
- Fix idea: do not let a new start kill the earlier live code (keep the last few), and add a challenge before the per-email cap refuses.

### [medium] Invite rate-limit rows keep the plain email for 7 days, against the privacy and deletion pages
- Where: server/mail/invite.ts:15,56; server/features/Me/deleteAccount.ts:43-44; views/PrivacyView.tsx:28,49; views/DeleteAccountInfoView.tsx:30
- Trigger: A adds x@y.com by email (row `invite-to:x@y.com`, window 7 days). X signs up and deletes the account that week. `deleteAccount` clears only `code-fail:` and `auth-code-email:` keys.
- Impact: the address stays in `rate_limits` although the page says rate-limit records with your email are deleted. The privacy page's "at most 1 hour / 24 hours" is false for every invite. The test at Me/deleteAccount.test.ts:74 does not cover this key.
- Confidence: high
- Fix idea: add `invite-to:${email}` to the cleared keys (or hash the address in the key) and state the 7 days on the privacy page.

### [medium] Several invites are sent to the provider at once with no retry; rejected ones are lost for good
- Where: server/mail/invite.ts:52-71; server/mail/mail.ts:48-55; server/features/Import/importService.ts:128
- Trigger: a Splitwise import creates several new placeholders (up to 10 pass the inviter cap). The loop schedules every `sendMail` as its own `after()` task, so all requests hit Resend together. Resend limits requests per second and answers 429 past it.
- Impact: some people are never told they were added. The error is only logged, the caps are already spent, and no later add mails them because the placeholder now exists. The inviter sees success.
- Confidence: medium (the parallel send is traced; the provider's limit is external and depends on the account)
- Fix idea: send the invites one after another in a single `after()` task and retry on 429.

### [low] A failed sign-in code mail is reported as sent and still costs quota
- Where: server/features/EmailAuth/handlers.ts:35-37; server/mail/mail.ts:48-55
- Trigger: Resend answers 429 or 5xx, or times out, on a code mail. The send runs after the response and is only logged.
- Impact: the screen says a code was sent, nothing arrives, the previous code is already overwritten, and each retry uses one of 5 per hour.
- Confidence: high
- Fix idea: retry once on 429/5xx, or await the send and return 503.

### [low] A failure while capping or preparing invites returns 500 after the change was committed, and the invite is never sent
- Where: server/mail/invite.ts:50,61; callers server/features/Groups/membersService.ts:39, server/features/Friends/friendsService.ts:41, server/features/Import/importService.ts:128
- Trigger: the inviter-name SELECT or a `rate_limits` upsert fails (dropped connection) after the transaction committed.
- Impact: the client sees an error although the member, friend or group was saved. A retry answers ALREADY_MEMBER, ALREADY_FRIENDS or ALREADY_IMPORTED, and the placeholder is never mailed.
- Confidence: high for the code path; rare
- Fix idea: catch and log inside `sendInvites`.

### [low] Per-address invite cap is bypassed with plus or dot aliases
- Where: server/mail/invite.ts:56
- Trigger: add victim+1@gmail.com ... victim+10@gmail.com (or dot variants). Each is a new placeholder with its own `invite-to:` key.
- Impact: one inbox gets 10 invites a day per sender account (200 app-wide), not at most 3 a week.
- Confidence: high
- Fix idea: strip `+tag` (and dots for gmail.com) when building the rate-limit key only.

### [low] Invisible combining characters get a domain past the invite link stripper
- Where: server/mail/invite.ts:21-23
- Trigger: group or inviter name `evil.c\u034Fom`, `evil\uFE0F.com` or `evil\u034F.com` (U+034F and variation selectors are category Mn, not Cc/Cf). Run through the same regex, all three come out unchanged.
- Impact: what reads as a domain reaches the subject and body of a mail to a stranger. Whether a mail client links it varies.
- Confidence: high that it passes the filter, low that it becomes a link
- Fix idea: strip `\p{Default_Ignorable_Code_Point}` before applying LINKS.

### [low] Overlapping code checks at the daily cap leave a phantom wrong guess
- Where: server/features/EmailAuth/handlers.ts:41-51; server/security/rateLimit.ts:38
- Trigger: the email has 9 wrong guesses in the window and two verify requests with the right code overlap. A reserves slot 10; B raises the count to 11, is refused and releases nothing; A succeeds and releases, leaving 10.
- Impact: the next sign-in or delete-account code check gets 429 for up to 24 h after only 9 wrong guesses.
- Confidence: high (traced); narrow window
- Fix idea: do not raise the count for a refused reservation (cap at `limit` and report whether the row was updated).

### [low] GET /api/health is public, unthrottled and queries the database on every hit
- Where: app/api/health/route.ts; server/features/Health/handlers.ts:4-7
- Trigger: anyone calls it in a loop.
- Impact: each call takes a pool connection (5 per instance by default) and keeps the database awake.
- Confidence: medium (impact depends on traffic and plan)
- Fix idea: cache a successful result in memory for a few seconds (a database-backed limit would not help).

## Checked, nothing to report
- Every mutating route has a limit except logout, which needs a valid session and only deletes it. Signed-in GETs have none; GET /api/fx shares one in-flight fetch and caches, and GET /api/invites/[code] takes a random uuid.
- Client key behind Vercel: rightmost `x-forwarded-for` when `TRUST_PROXY=true`; the shared bucket without it is documented. Vercel's env settings were not checked.
- Counter upsert is atomic, blocked calls do not extend the window, per-user limits run after auth.
- Mail injection: sent as JSON to Resend, names are HTML-escaped, the subject has CR/LF removed, the address is URL-encoded in the link, the validator rejects quotes, angle brackets and `|`.
- Logs carry subject and recipient, never codes. Reserved test domains are not sent to Resend. Wrong-guess lockout by a third party is a documented trade-off and is not reported.
