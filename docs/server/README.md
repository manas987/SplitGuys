# Server (REST API)

> The API lives inside the Next.js app: `apps/web/src/app/api/**/route.ts` wires routes to `apps/web/src/server`. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/web/src/app/api/**/route.ts` | one line per method: `export const POST = route({...}, handler)` |
| `apps/web/src/server/http/route.ts` | `route()` wrapper, `clientKey`, `Ctx`/`AuthCtx` types |
| `apps/web/src/server/http/errors.ts` | `HttpError`, `badRequest`, `unauthenticated`, `notFound`, `conflict`, `notEligible`, `errorResponse` |
| `apps/web/src/server/http/json.ts` | `json`, `noContent`, bigint-safe `stringify` |
| `apps/web/src/server/http/pagination.ts` | `encodeCursor`, `decodeCursor`, `toPage` |
| `apps/web/src/server/http/auth.ts`, `cookies.ts` | session lookup, cookie helpers |
| `apps/web/src/server/db/client.ts` | `pool()`, `withTx()`, `retryDead()`, `poolConfig()` |
| `apps/web/src/server/db/migrate.ts`, `migrations/*.sql`, `seed.ts` | schema ([../architecture/data-model.md](../architecture/data-model.md)) |
| `apps/web/src/server/security/*` | origin, rate limits, session tokens, image sniffing, authz test kit |
| `apps/web/src/server/features/<Feature>/` | `handlers.ts` + `*Service.ts` + tests, one folder per area |
| `apps/web/src/server/mail/` | `sendMail`, `bg.after`, invite mails |
| `apps/web/src/server/realtime/ably.ts` | live-sync tokens and pings |
| `apps/web/src/server/storage.ts` | receipt bytes (Blob or disk) |
| `apps/web/src/server/env.ts` | zod-parsed env (`env()` re-parses every call) |
| `apps/web/src/server/test/` | `preload.ts` (forces `TEST_DATABASE_URL`), `fixtures.ts`, `http.ts` (`call`, `errCode`), `envDrift.test.ts` |

## How it works
### Layers
1. **Route file**: picks `auth`, the zod `body`/`query` schema from `@repo/validator`, an optional `rateLimit`, and the handler.
2. **`route()`** (`http/route.ts:83`): new `requestId` → CSRF origin check on non-GET/HEAD (403 `CSRF_REJECTED`) → per-client rate limit → `resolveUser` (401 `UNAUTHENTICATED`, clearing a dead cookie) → per-user rate limit → every path param must be a uuid (404) and is lower-cased (Map keys and advisory locks compare ids as text) → JSON body (needs `application/json`, else 415; malformed → 400) → query from search params → handler. Handler returns data (200 JSON), a `Response`, or `undefined` (204).
3. **Handlers** (`features/X/handlers.ts`): unpack `ctx`, call the service with `pool()`, wrap creates in `json(..., {status: 201})`.
4. **Services** (`features/X/*Service.ts`): take `db: Db` (pool or tx client) first, then `me`. Writes run in `withTx`; access checks run inside the tx with locks. They throw `HttpError`s or core `SplitError`s.
5. **DB**: `pg` pool cached on `globalThis`, small per instance (`PG_POOL_MAX`, default 5), TLS for non-local hosts. `pool().query` retries a read-only query (`isReadOnly`: SELECT / WITH…SELECT, no writes) once on a dead pooled connection; writes are never re-sent. `withTx` = BEGIN/COMMIT/ROLLBACK; deferred trigger errors reject at COMMIT.
6. **Errors** (`errorResponse`): `ZodError` → 400 `VALIDATION_ERROR` with `z.flattenError` details; `SplitError` → 422 `SPLIT_INVALID` `{reason}`; `HttpError` → its status/code/headers; anything else → logged with requestId, 500 `INTERNAL` `{requestId}` (never leaks).

### Error codes
| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_CODE`, `NAME_REQUIRED` |
| 401 | `UNAUTHENTICATED` |
| 403 | `CSRF_REJECTED` |
| 404 | `NOT_FOUND` (also used for "not allowed") |
| 409 | `BALANCE_NOT_ZERO`, `BALANCES_NOT_SETTLED`, `ALREADY_MEMBER`, `ALREADY_FRIENDS`, `ALREADY_IMPORTED`, `ID_TAKEN`, `STALE_EDIT` |
| 413 / 415 | `PAYLOAD_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` |
| 422 | `SPLIT_INVALID`, `NOT_PARTICIPANT_ELIGIBLE`, `OVERPAYMENT` |
| 429 | `RATE_LIMITED` (+ `Retry-After`) |
| 503 | `REALTIME_OFF`, `FX_UNAVAILABLE` |
| 500 | `INTERNAL` |

Body: `{ "error": { "code", "message", "details"? } }`. The full union is `ErrorCode` in `packages/validator/src/responses.ts`.

### Pagination
Keyset: services fetch `limit + 1` rows; `toPage` returns `{items, nextCursor}` where cursor = base64url(`sortKey|id`). `decodeCursor` range-checks the date/time and uuid (400 on garbage). Timestamps must be passed as `created_at::text` to keep microseconds.

## Feature docs
[Activity](features/Activity.md) · [Auth](features/Auth.md) · [Balances](features/Balances.md) · [Comments](features/Comments.md) · [EmailAuth](features/EmailAuth.md) · [Expenses](features/Expenses.md) · [Friends](features/Friends.md) · [Fx](features/Fx.md) · [Groups](features/Groups.md) · [Health](features/Health.md) · [Import](features/Import.md) · [Me](features/Me.md) · [Payments](features/Payments.md) · [Realtime](features/Realtime.md) · [Receipts](features/Receipts.md) · [shared](features/shared.md)

## How to add an endpoint (TDD)
1. Add or extend the zod schema in `packages/validator/src/<area>.ts` (+ its test) and the response type in `responses.ts`.
2. Write a failing service test in `features/<Feature>/<x>Service.test.ts` using `test/fixtures.ts` (`resetDb`, `makeUser`, `makeGroup`, `authed`, …) and, for HTTP behaviour, `test/http.ts` `call(handler, {body, as, params})`.
3. Implement the service (take `db`, `me`; writes in `withTx`; `requireMember(..., true)` / `requireWritable` inside the tx; `logActivity` for user-visible changes).
4. Add the handler and `apps/web/src/app/api/<path>/route.ts`. Pick `rateLimit` for anything that mails people or is costly.
5. Add the client call in `packages/api-client/src/endpoints.ts`, a query/mutation in `react/`, and the key in `keys.ts`.
6. Add authz cases to `server/security/authz*.test.ts` if it touches someone else's data.
7. Keep every file ≤ 300 lines; update this doc and the feature doc.

## Rules and invariants
- Never 403 for authorisation: return 404.
- Background work after a response goes through `bg.after` (Vercel kills bare promises).
- New env vars must be added to `apps/web/.env.example` (`server/test/envDrift.test.ts`).
- Money crosses the wire as strings; `json()` handles bigint.

## Tests
Server tests are `bun test src` in `apps/web` and need Postgres (`bun run db:up`, `TEST_DATABASE_URL`). Wrapper tests: `http/route.test.ts`, `errors.test.ts`, `json.test.ts`, `pagination.test.ts`. See [../ops/dev-and-testing.md](../ops/dev-and-testing.md).

## Gotchas
- `TRUST_PROXY` must be `true` on Vercel or rate limits share one bucket.
- Next 16 has breaking changes (`apps/web/AGENTS.md`).

## Known issues
CSP still allows `unsafe-inline` (T-08, skipped by choice).
