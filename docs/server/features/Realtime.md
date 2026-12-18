# Realtime (server)

> Ably token endpoint and the server-side "something changed" pings. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Realtime/handlers.ts` | `token` → `{token}` or 503 `REALTIME_OFF` |
| `apps/web/src/server/realtime/ably.ts` | `realtimeToken(userId)`, `notify(userIds)`, `realtimeIO` (test seam) |
| `apps/web/src/server/features/shared/activity.ts` | `logActivity` calls `notify` |
| `packages/core/src/realtime.ts` | `channelFor`, `REALTIME_EVENT` |
| `apps/web/src/app/api/realtime/token/route.ts` | `GET` (auth) |

## How it works
1. No Ably SDK on the server. `jwt()` signs an HS256 JWT with the secret half of `ABLY_API_KEY` (`appId.keyId:secret`), `kid` = key name, claims `x-ably-capability` and `x-ably-clientId`.
2. `realtimeToken(me)`: subscribe-only on `user:<me>`, 1 h, clientId = my id.
3. `notify(ids)`: dedupes, maps to channels, and in `bg.after` POSTs `https://rest.ably.io/messages` `{channels, messages: {name: "changed"}}` with a 60 s server JWT (publish on `user:*`). Errors are logged, never thrown.
4. Client side: [../../architecture/offline-and-sync.md](../../architecture/offline-and-sync.md).

## API / interface
| Method | Path | Auth | Output | Errors |
|---|---|---|---|---|
| GET | `/api/realtime/token` | yes | `{token}` | 401, 503 `REALTIME_OFF` (no key) |

## Rules and invariants
- Pings carry no data; a device can only subscribe to its own channel.
- Under `NODE_ENV=test`, `realtimeIO.fetch` is null, so nothing is sent unless a test swaps it.
- The web CSP `connect-src` must allow `*.ably.net` and `*.ably-realtime.com` (`apps/web/next.config.ts`).

## Tests
`server/realtime/ably.test.ts`, `features/shared/sync.test.ts` (one ping per write to actor + members, token endpoint 401/200/503).

## Gotchas
- `notify` is scheduled inside the tx callback, so it still fires if the tx rolls back (B-32).
- Clients invalidate every query on each ping (B-26).

## Known issues
B-26, B-32, F-06.
