# Health (server)

> Liveness + database check. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Health/handlers.ts` | `get()` runs `SELECT 1`, returns `{ok: true}` |
| `apps/web/src/app/api/health/route.ts` | `GET`, `auth: false` |

## How it works
`route({auth: false}, health.get)`: no session needed; a DB failure throws and becomes 500 `INTERNAL` via `errorResponse`.

## API / interface
| Method | Path | Auth | Output | Errors |
|---|---|---|---|---|
| GET | `/api/health` | no | `{ok: true}` | 500 when Postgres is unreachable |

## Rules and invariants
- Must stay unauthenticated and cheap (used by monitors and `api.health()`).

## Tests
`Health/handlers.test.ts`: 200 `{ok: true}` without auth.

## Gotchas
None.

## Known issues
None.
