# Auth (server)

> Sessions: creation, the cookie/token response, logout. Sign-in codes live in [EmailAuth.md](EmailAuth.md). Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Auth/authService.ts` | `createSession(db, user)`, `logout(db, token)` |
| `.../handlers.ts` | `respond(session, client, status)`, `logout` handler |
| `apps/web/src/server/http/auth.ts` | `sessionToken(req)`, `resolveUser(req)` |
| `apps/web/src/server/http/cookies.ts` | `SESSION_COOKIE = "sw_session"`, `sessionCookie`, `clearSessionCookie`, `readCookie` |
| `apps/web/src/server/security/session.ts` | `newSessionToken`, `hashToken` |
| `apps/web/src/app/api/auth/logout/route.ts` | `POST` |

## How it works
1. `createSession`: deletes my expired sessions (lazy sweep, `ponytail:`), inserts `sha256(token)` with `expires_at = now() + 30 days`, returns `{user, token}`.
2. `respond`: `client === "mobile"` → JSON `{user, token}`; otherwise `{user}` + `Set-Cookie: sw_session=…; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000` (+ `Secure` if `APP_ORIGIN` is https).
3. Every authenticated request: `resolveUser` takes the Bearer token if present, else the cookie; joins `sessions`/`users` on the hash, not expired, `status = 'active'`.
4. `POST /api/auth/logout`: deletes the current session row, 204 with a clearing cookie.

## API / interface
| Method | Path | Auth | Output | Errors |
|---|---|---|---|---|
| POST | `/api/auth/logout` | yes | 204 + clear cookie | 401 |

## Rules and invariants
- Tokens are 32 random bytes (base64url, 43 chars); only the sha256 hex is stored.
- Web never receives the token in a body; mobile never gets a cookie.
- A 401 caused by a dead cookie also clears it (`http/route.ts` `staleCookie`).

## Tests
`Auth/authService.test.ts` (token works, hash only, expired sweep, logout), `Auth/handlers.test.ts` (logout 204, bogus cookie → 401 + clearing cookie), `http/auth.test.ts`, `http/cookies.test.ts`, `security/session.test.ts`.

## Gotchas
- Sessions are never refreshed or extended; after 30 days the user signs in again.
- Account deletion deletes all sessions; there's no "sign out other devices" endpoint.

## Known issues
B-04 (client side of 401), B-31.

See also [../../architecture/auth-and-security.md](../../architecture/auth-and-security.md).
