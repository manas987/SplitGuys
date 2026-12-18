# Architecture overview

> The whole system on one page: clients, API, storage, third parties, deploy, and one request end to end. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/web` | Next.js 16: web UI **and** the REST API (`src/app/api/**/route.ts`) |
| `apps/web/src/server` | server code: `db/`, `http/`, `security/`, `features/<Feature>/`, `mail/`, `realtime/`, `storage.ts`, `env.ts` |
| `apps/mobile` | Expo / React Native app (Android first) |
| `packages/core` | pure domain logic (money, splits, balances, FX, CSV) |
| `packages/api-client` | fetch client + React Query layer used by both apps |
| `packages/validator` | zod request schemas + response types |
| `apps/web/vercel.json` | build command `bun run vercel-build` (migrate, then `next build`) |
| `docker-compose.yml` | local Postgres 16 on port 5435 |

## System diagram
```
 Web browser (Next pages, React Query,       Android app (Expo, React Query,
 localStorage cache, sw.js shell)             AsyncStorage cache, SecureStore token)
        |  cookie sw_session                         |  Authorization: Bearer <token>
        |  same origin                               |  EXPO_PUBLIC_API_URL
        v                                            v
 +---------------------------------------------------------------+
 | Vercel: apps/web (Next.js 16)                                  |
 |  proxy.ts (page redirects by cookie presence)                  |
 |  /api/** route.ts -> route() wrapper -> handlers -> services   |
 +---------------------------------------------------------------+
     |            |              |              |             |
     v            v              v              v             v
 Neon Postgres  Vercel Blob    Ably REST      Resend       open.er-api.com
 (pg pool,      (private       (live-sync     (sign-in     (USD FX rates,
  pooled URL)    receipts)      pings)         codes,       12h cache)
                                               invites)
        ^                         |
        |   Ably WebSocket <------+  clients subscribe to user:<id> with a JWT from /api/realtime/token
```

## Deploy and domains
- Web + API: Vercel project with root `apps/web`; Neon Postgres via the Vercel integration (`DATABASE_URL` pooled at runtime, `DATABASE_URL_UNPOOLED` for migrations); private Vercel Blob store for receipts. Every deploy, Preview included, runs migrations first. Full steps: [../ops/deploy-vercel.md](../ops/deploy-vercel.md).
- `APP_ORIGIN` = `https://splitguys.bytesac.com` (custom domain): used for the CSRF check, cookie `Secure` flag, invite/join links and email links. `appOrigins()` also accepts the deployment's own Vercel hosts (`security/origin.ts`).
- Mobile release builds bake `EXPO_PUBLIC_API_URL` (https, non-local; checked in `apps/mobile/src/env.ts` `releaseApiUrl`). The production API URL used for the APK is `https://split-guys-wine.vercel.app`. Android App Links accept both hosts (`apps/mobile/app.config.ts:26`). Release steps: [../ops/release-android.md](../ops/release-android.md), [../ops/play-store.md](../ops/play-store.md).
- Optional integrations degrade gracefully: no `ABLY_API_KEY` → no pings (`REALTIME_OFF`); no Resend → mail only to the outbox dir (dev) or dropped with a warning (prod); no `BLOB_READ_WRITE_TOKEN` → receipts on local disk.

## How a request flows (POST /api/expenses from the web)
1. UI: `AddExpenseModal` builds an `ExpenseInputBody` and calls `useCreateExpense().fire(input)` (`packages/api-client/src/react/offline.ts`). `withId` adds a client uuid; the mutation runs in the serial `sync` scope (paused while offline and persisted).
2. Client: `createClient.request("POST", "/expenses")` → `fetch("/api/expenses")` with the cookie (`credentials: "include"`).
3. Next route `apps/web/src/app/api/expenses/route.ts`: `export const POST = route({ auth: true, body: ExpenseInput }, expenses.create)`.
4. `route()` (`server/http/route.ts`): Origin check → rate limit (if set) → `resolveUser` (session hash lookup) → uuid path params → zod body → handler.
5. Handler `features/Expenses/handlers.ts` → service `createExpense` (`expensesService.ts`): idempotency check (`alreadyCreated`), `computeShares` from `@repo/core`, then in `withTx`: `checkEligibility` (locks memberships), `writeExpense`, `logExpenseActivity`.
6. COMMIT fires the deferred balance trigger (Σpaid = Σowed = amount).
7. Response: `json()` serialises bigint as strings. `logActivity` scheduled `notify()` with `bg.after`, so after the response Ably pings every visible user.
8. Client `after` invalidates `expenses`, `balances`, `groups`, `friends`, `activity`; other devices refetch on their ping.

Errors anywhere become `{error: {code, message, details?}}` via `errorResponse` ([../server/README.md](../server/README.md)).

## Rules and invariants
- One API for both clients; the web UI calls it through the same `@repo/api-client` as mobile.
- Server is stateless across instances: rate limits live in Postgres, FX cache is per instance and optional.
- Background work after a response must use `bg.after` (`server/mail/mail.ts`), because Vercel kills bare promises.
- Money is bigint minor units end to end ([money-and-splits.md](money-and-splits.md)).

## Tests
Unit tests per package; server tests hit a real Postgres (`TEST_DATABASE_URL`); Playwright e2e in `apps/web/e2e`. See [../ops/dev-and-testing.md](../ops/dev-and-testing.md).

## Gotchas
- `apps/web/AGENTS.md`: this Next.js version has breaking changes; read `node_modules/next/dist/docs/` before using Next APIs. Middleware is `src/proxy.ts` (Next 16 "proxy").
- Preview deployments migrate whatever DB they point at; never point Preview at production.

## Known issues
CSP `unsafe-inline` (T-08, skipped by choice).
