# Health (server)

> Liveness + database check. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Health/handlers.ts` | `get()` returns `{ok: true}` without touching the DB (hunt #84: public, so it must not load Postgres) |
| `apps/web/src/app/api/health/route.ts` | `GET`, `auth: false` |

## How it works
`route({auth: false}, health.get)`: no session needed. It reports the app is up, not the DB.

## API / interface
| Method | Path | Auth | Output | Errors |
|---|---|---|---|---|
| GET | `/api/health` | no | `{ok: true}` | none |

## Rules and invariants
- Must stay unauthenticated and cheap (used by monitors and `api.health()`).

## Tests
`Health/handlers.test.ts`: 200 `{ok: true}` without auth.

## Gotchas
None.

## Known issues
None.
