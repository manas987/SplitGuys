# EmailAuth (server)

> Passwordless sign-in and sign-up with a 6-digit emailed code. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/EmailAuth/handlers.ts` | `start`, `verify`, `guardCode`; `START_LIMIT`, `VERIFY_LIMIT`; re-exports `bg` |
| `.../emailAuthService.ts` | `isActive`, `issueCode`, `consumeCode`, `checkCode`, `verify`, `codeEmail`, `invalidCode` |
| `apps/web/src/server/mail/mail.ts` | `sendMail`, `bg.after` |
| `apps/web/src/app/api/auth/start/route.ts`, `verify/route.ts` | wiring (no auth) |

## How it works
1. `POST /auth/start {email}`: rate limits `auth-code-email:<email>|<client>` 5/h `auth-code-email:<email>` 15/h and `auth-code-all` 1000/day (429 with Retry-After; a refused request or a mail that fails to send gives its counts back); `issueCode` stores sha256(`email:code`), 10 min, attempts 0 (replaces any old code); mail sent after the response; returns `{newUser}`.
2. `POST /auth/verify {email, code, name?, client}`: `guardCode` reserves a slot on `code-fail:<email>` (10/24 h) and gives it back unless the result is `INVALID_CODE`.
3. `svc.verify`: not active + no name → check code without consuming → 400 `NAME_REQUIRED`. Else, in one tx: `consumeCode` (atomic `DELETE … RETURNING` of a matching, unexpired code with `attempts < 5`, so two concurrent verifies can't both win) → upsert user (new / claim invited / keep active name) → `createSession`. No match → `checkCode` outside the tx (UPDATE … attempts+1, so the wrong guess counts even though the tx rolled back) → 400 `INVALID_CODE`. Then `respond` (201 created or claimed, else 200). `issueCode` also sweeps codes that expired over a day ago.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| POST | `/api/auth/start` | no | `AuthStart {email}` → `{newUser: boolean}` | 400, 403 CSRF, 429 (30/h per client + per-email caps) |
| POST | `/api/auth/verify` | no | `VerifyCode {email, code, name?, client}` → `AuthResponse {user, token?}` (+ cookie for web) | 400 `INVALID_CODE` / `NAME_REQUIRED`, 429 (30/10 min per client, 10 wrong/day per email) |

## Rules and invariants
- The code is never in the email subject (subjects are logged); mail logging prints subject and recipient only (`mail/mail.ts`).
- One live code per email; 5 wrong guesses kill it; a right code is single use.
- An invited placeholder keeps its id when claimed, so earlier balances carry over.
- `newUser` makes emails enumerable by design (comment in `handlers.ts`).

## Tests
`EmailAuth/handlers.test.ts`: mail contents and hashing, `newUser`, cookie vs token, single use, NAME_REQUIRED keeps the code, invited claim, name not overwritten, 5-guess death, expiry/replacement, daily cap, right codes don't count, per-(email, client) limit.

## Gotchas
- 10 wrong guesses lock an email out for a day (documented trade-off).
- In tests `bg.after` is stubbed (`server/test/preload.ts`); tests that read mail stub it themselves.
- Without Resend in dev, codes land as JSON files in `MAIL_OUTBOX_DIR` (default `./.data/outbox`).

## Known issues
None.

See also [../../architecture/auth-and-security.md](../../architecture/auth-and-security.md).
