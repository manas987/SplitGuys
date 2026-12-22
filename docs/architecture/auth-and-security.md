# Auth and security

> Email-code login, sessions, CSRF, rate limits, authorization helpers, receipts storage and invite links. Last verified against code: 2026-12-22.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/EmailAuth/emailAuthService.ts` | `issueCode`, `checkCode`, `verify`, `isActive`, `codeEmail` |
| `apps/web/src/server/features/EmailAuth/handlers.ts` | `start`, `verify`, `guardCode`, rate-limit constants |
| `apps/web/src/server/features/Auth/authService.ts` | `createSession` (30 days), `logout` |
| `apps/web/src/server/features/Auth/handlers.ts` | `respond()` (cookie vs token), `logout` |
| `apps/web/src/server/http/auth.ts` | `sessionToken()`, `resolveUser()` |
| `apps/web/src/server/http/cookies.ts` | `sw_session` cookie flags, `readCookie` |
| `apps/web/src/server/security/session.ts` | `newSessionToken()` (32 random bytes, base64url), `hashToken()` (sha256 hex) |
| `apps/web/src/server/security/origin.ts` | `checkOrigin`, `appOrigins` (CSRF) |
| `apps/web/src/server/security/rateLimit.ts` | Postgres fixed-window counters |
| `apps/web/src/server/security/sniffImage.ts` | magic-byte image type |
| `apps/web/src/server/features/shared/access.ts` | `visibleTo`, `requireMember`, `areFriends`, `friendsAmong`, `befriend` |
| `apps/web/src/server/features/Expenses/expenseWrite.ts` | `requireVisible`, `requireWritable`, `checkEligibility` |
| `apps/web/src/server/features/Groups/invites.ts` | join-by-link codes |
| `apps/web/src/server/storage.ts` | receipt bytes: Vercel Blob (private) or local disk |
| `apps/web/next.config.ts` | CSP and security headers |
| `apps/web/src/proxy.ts` | page redirects by cookie presence (no validation) |
| `apps/web/src/lib/api.ts`, `lib/format.ts` (`safeNext`) | web 401 → `/login?next=`; same-origin redirect after login |
| `apps/mobile/src/state/tokenStore.ts`, `AuthProvider.tsx` | mobile token in SecureStore (`sw.token`) |

## How it works
### Sign in (passwordless)
1. `POST /api/auth/start {email}` → `EmailAuth/handlers.ts` `start`: two rate limits on the email (below), `issueCode` stores sha256(`email:code`) with 10 min TTL, attempts reset. Mail goes out after the response via `bg.after` (`mail/mail.ts`). Returns `{newUser}` (true for new and `invited` emails; enumerable by design).
2. `POST /api/auth/verify {email, code, name?, client}` → `guardCode` (daily wrong-guess cap) → `svc.verify`:
   - not active and no name → `checkCode(..., consume=false)` then 400 `NAME_REQUIRED` (code kept).
   - `checkCode` atomically increments `attempts` on a wrong guess; dead at 5 or expired → 400 `INVALID_CODE`. Right code is deleted.
   - Upsert user by email: new → insert; `invited` → takes the given name and becomes active, same id (balances carry over); active → name untouched.
   - `createSession` → 201 if created/claimed, else 200.
3. `respond()` (`Auth/handlers.ts`): `client: "mobile"` → `{user, token}` in the body; `web` (default) → `{user}` + `Set-Cookie: sw_session=<token>; HttpOnly; SameSite=Lax; Path=/; Max-Age=30d` (+ `Secure` when APP_ORIGIN is https).
4. `POST /api/auth/logout` deletes the session row and clears the cookie.

### Each request
`route()` (`http/route.ts`) → `checkOrigin` for non-GET/HEAD → optional client rate limit → `resolveUser`: Bearer header wins over the cookie (`http/auth.ts:6`); looks up `sessions.token_hash = sha256(token)` with `expires_at > now()` and `users.status = 'active'`. Missing → 401 `UNAUTHENTICATED`; if the dead credential was the cookie, the 401 also clears it so `proxy.ts` stops bouncing. JSON bodies over 3 MB → 413 `PAYLOAD_TOO_LARGE` (Content-Length or actual length); request zod failures → 400 `VALIDATION_ERROR` via `parse()`, while a ZodError thrown anywhere else is a logged 500. Deletes, restores, group/me/invite PATCHes share `WRITE_LIMIT` (600/h per user). Receipt and cover uploads check access before reading the body.

### Clients
- Web: cookie only, `credentials: "include"`. `onUnauthorized` → `toLogin()` replaces location with `/login?next=…` (`apps/web/src/lib/api.ts`). `proxy.ts` only checks cookie presence for `/dashboard`, `/groups`, … and redirects `/login` → `/dashboard` when a cookie exists.
- Mobile: token in `expo-secure-store` under `sw.token` (never AsyncStorage). `onUnauthorized` → `signOut()` clears token and `queryClient`, but only when the 401 was for the token stored now (a request sent before a fresh sign-in is ignored, C3); `auth.verify` stores the new token via `onToken` before resolving; `Stack.Protected` routes to `(auth)/login`.

Invite emails carry sender-typed names (inviter, group) with links, domains, IPs and control characters stripped, capped at 60 characters (`mail/invite.ts` `cleanName`).

## Rules and invariants
- Only token hashes are stored: sessions (`sessions.token_hash`), codes (`email_codes.code_hash`).
- CSRF (`security/origin.ts:6`): requests with `Authorization: Bearer …` skip; otherwise a present `Origin` must exactly equal one of `appOrigins(APP_ORIGIN)` (APP_ORIGIN + `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL`, `VERCEL_BRANCH_URL`); a missing Origin is rejected only if the `sw_session` cookie is present. Failure → 403 `CSRF_REJECTED`.
- Every path param must be a uuid or the route 404s (`http/route.ts:113`).
- Rate limits (`rate_limits` table, shared by all instances). Key = `name:` + client IP (rightmost `x-forwarded-for` when `TRUST_PROXY=true`, else one shared `local` bucket) or user id when `per: "user"`. Over → 429 `RATE_LIMITED` + `Retry-After`. Per-user caps per hour: expense+payment create 600, expense edit 600, comment 300, group create 60, plus the older auth/import/friend/member/join/receipt/delete ones (`*_LIMIT` in each `handlers.ts`).

| Limit | Value | Where |
|---|---|---|
| auth-start (per client) | 30 / h | `EmailAuth/handlers.ts:12` |
| auth-verify (per client) | 30 / 10 min | `:13` |
| code mail per (email, client) | 5 / h | `:15` |
| code mail per email | 15 / h | `:16` |
| wrong codes per email | 10 / 24 h (right codes give the slot back) | `:19`, `guardCode` |
| receipt upload (user) | 30 / h | `Receipts/handlers.ts:7` |
| add-member, add-friend (user) | 60 / h | `Groups/handlers.ts:8`, `Friends/handlers.ts:7` |
| join-group (user) | 30 / h | `Groups/handlers.ts:30` |
| import-preview / import (user) | 60 / h, 20 / h | `Import/handlers.ts:7-8` |
| delete-account (user) | 10 / h | `Me/handlers.ts:11` |
| invite mails per inviter | 10 / 24 h (over any invite cap → added but not mailed) | `mail/invite.ts` `INVITE_LIMIT` |
| invite mails per address, all inviters | 3 / 7 days, keyed on a sha256 of the address with `+tag` and Gmail dots removed (no email stored) | `mail/invite.ts` `RECIPIENT_LIMIT`, `recipientKey` |
| sign-in code mails, whole app | 1000 / day | `EmailAuth/handlers.ts` `ALL_CODES` |
| invite mails, whole app | 200 / 24 h | `mail/invite.ts` `GLOBAL_LIMIT` |

- Authorization helpers (return 404, never 403, so existence doesn't leak):
  - `visibleTo(n)` SQL: I have a share in expense `e`, or I'm a current member of its group (`shared/access.ts:5`).
  - `requireMember(db, groupId, me, lock?)`: current member (deleted groups included), optional `FOR SHARE` on my membership row.
  - `requireVisible` / `requireWritable` (`Expenses/expenseWrite.ts:35,50`): writable = visible, and for group expenses I'm a member of a non-deleted group. Removed members keep read-only access to expenses they have a share in.
  - `checkEligibility` (`expenseWrite.ts:62`): group → everyone involved is a member (locked FOR SHARE) else 422 `NOT_PARTICIPANT_ELIGIBLE`; non-group → I'm involved and all others are my friends.
- Receipts: max 4 MB (Vercel caps bodies at 4.5 MB) (`Receipts/receiptsService.ts:9`); handler rejects by `Content-Length` before buffering (`handlers.ts:12`); type from magic bytes only (JPEG/PNG/WebP), never the client type or filename; storage key is server-made `<uuid>.<ext>` validated by regex (`storage.ts:11`). Blob store is private; bytes are only served by `GET /api/receipts/:id` after `visibleTo`, with `nosniff` and `cache-control: private`.
- Invite codes: random uuid in `groups.invite_code`, created on first `POST /groups/:id/invite`, replaced by `PATCH` (old links die). Preview/join 404 for unknown, reset or deleted groups; join is idempotent.
- Headers (`next.config.ts`): CSP (`script-src 'self' 'unsafe-inline'`, `connect-src` allows Ably), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`.
- Post-login redirect is same-origin only: `safeNext()` (`apps/web/src/lib/format.ts:24`).
- Account deletion requires a fresh email code and zero balances; see [../server/features/Me.md](../server/features/Me.md).

## Tests
- `server/security/authz.test.ts`, `authz.auth.test.ts`, `authz.idor.test.ts`, `authz.upload.test.ts`: matrix using `authzKit.ts` (`world()` with victim, attacker, friends, groups).
- `server/security/audit/*.test.ts`: regression tests for past findings (cursor, eligibility and balance races via fixtures `waitForLockWaiters`, create rate limits, headers, open redirect, removed member).
- `origin.test.ts`, `rateLimit.test.ts`, `session.test.ts`, `sniffImage.test.ts`; `EmailAuth/handlers.test.ts` (code flow, caps); `Auth/handlers.test.ts`; `http/auth.test.ts`, `cookies.test.ts`.

## Gotchas
- Without `TRUST_PROXY=true` in production every client shares one rate-limit bucket (warns once, `http/route.ts:48`).
- `checkOrigin` and `sessionToken` share one Bearer parser (`http/auth.ts` `bearerToken`); a malformed Bearer header gets the normal Origin check.
- Anyone can lock an email out of login for a day with 10 wrong guesses (documented trade-off, `EmailAuth/handlers.ts:18`).
- Expired sessions are only deleted at that user's next sign-in (`ponytail:` in `Auth/authService.ts`).

## Known issues
CSP still allows `unsafe-inline` (T-08, skipped by choice).
