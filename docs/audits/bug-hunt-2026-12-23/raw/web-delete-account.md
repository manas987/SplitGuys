# web-delete-account: Web page /delete-account, its rendering, states and the flow it links to

### [medium] "Sign in to delete" sends already signed-in users to the dashboard, not Account
- Where: apps/web/src/views/DeleteAccountInfoView.tsx:28; apps/web/src/proxy.ts:15
- Trigger: A signed-in user (has `sw_session` cookie) opens /delete-account and clicks "Sign in to delete" (href `/login?next=%2Faccount`). The proxy redirects any cookie-bearing request for /login to `/dashboard` and drops `next`. With a stale cookie the chain is /login -> /dashboard -> 401 (cookie cleared) -> /login?next=%2Fdashboard, so `/account` is lost there too.
- Impact: The only call to action on the Play account-deletion page lands on the dashboard with no hint of where to delete.
- Confidence: high
- Fix idea: Link to `/account` (the proxy already sends signed-out users to `/login?next=%2Faccount`); for the stale-cookie case nothing more is needed, as toLogin then carries `next=/account`.

### [medium] Page says email-keyed rate-limit records are deleted, but the invite record with the address survives up to 7 days
- Where: apps/web/src/views/DeleteAccountInfoView.tsx:34; apps/web/src/server/features/Me/deleteAccount.ts:43; apps/web/src/server/mail/invite.ts:14,56
- Trigger: Someone adds x@y.com by email (creates `rate_limits` row `invite-to:x@y.com`, window 7 days). x signs up and deletes the account within that week. `deleteAccount` clears only `code-fail:<email>` and `auth-code-email:<email>`, so the `invite-to:x@y.com` row, with the plain address, remains until it expires (and a later sweep).
- Impact: The public deletion disclosure (required by Google Play) is false: the email address is retained after deletion. The linked privacy page (PrivacyView.tsx, "up to 1 hour, or 24 hours") is wrong for the same key.
- Confidence: high
- Fix idea: Either add `invite-to:<email>` to the keys cleared in deleteAccount (loses the anti-spam count for that address), or keep it hashed and state the 7-day retention on both pages.
