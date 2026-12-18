# SplitGuys developer docs

> Index and map. Start here, pick the one area doc for your task, read only that, then check its backlog IDs. Last verified against code: 2026-12-18.

## How to use these docs
1. Skim the repo map below to find where your change lives.
2. Open the single row in "If you're working on X" that matches. Each area doc is small and follows [_TEMPLATE.md](_TEMPLATE.md): Files, How it works, Rules and invariants, API, Tests, Gotchas, Known issues.
3. Read the "Rules and invariants" before changing anything; they cite the `file:line` that enforces each rule.
4. Look up the IDs under "Known issues" in [audits/backlog.md](audits/backlog.md) (B = bugs, U = UX, F = features, C = cleanup, T = tests/tooling) so you don't re-discover or re-break them.
5. When you change behaviour, update that doc (and its "Last verified" date) and the backlog row in the same change.

Hard rules for every change: TDD; every source file ≤ 300 lines (`bun run check-size`); money is `bigint` minor units, never floats. See the root `CLAUDE.md`.

## Repo map
```
apps/
  web/                    Next.js 16: web UI + REST API (Vercel)
    src/app/              pages (thin) + api/**/route.ts (one line per method)
    src/views/            page bodies
    src/components/       app components, ui/ primitives, import/, landing/
    src/lib/              api instance, split form, formatting, toasts, URL params
    src/proxy.ts          cookie-presence redirects (Next 16 "proxy")
    src/server/           db/ (migrations, client), http/ (route wrapper, errors),
                          security/, features/<Feature>/, mail/, realtime/, storage.ts, env.ts
    e2e/                  Playwright journeys
  mobile/                 Expo / React Native (Android)
    src/app/              expo-router routes
    src/features/         screens + helpers per area
    src/ui/               UI kit, theme, haptics, toasts
    src/state/            auth, token store, query client, api
    e2e/                  adb smoke test
packages/
  core/                   money, splits, balances, debts, FX, spending, categories, Splitwise CSV
  api-client/             fetch client + React Query (queries, mutations, offline queue, live sync)
  validator/              zod request schemas + response types
scripts/check-file-size.ts
docker-compose.yml        local Postgres (dev, test, e2e databases)
```

## If you're working on X, read Y
| Working on | Read |
|---|---|
| The big picture, deploy, domains, request flow | [architecture/overview.md](architecture/overview.md) |
| Tables, columns, constraints, triggers, soft delete | [architecture/data-model.md](architecture/data-model.md) |
| Amount parsing, splits, remainders, balances, debt simplification, FX | [architecture/money-and-splits.md](architecture/money-and-splits.md) |
| Offline cache, queued writes, pending rows, live sync, hydration | [architecture/offline-and-sync.md](architecture/offline-and-sync.md) |
| Login, sessions, CSRF, rate limits, authz helpers, receipts storage, invite codes | [architecture/auth-and-security.md](architecture/auth-and-security.md) |
| Adding or changing an API endpoint, error codes, pagination | [server/README.md](server/README.md) |
| Activity feed | [server/features/Activity.md](server/features/Activity.md) |
| Sessions and logout | [server/features/Auth.md](server/features/Auth.md) |
| Dashboard balances endpoint | [server/features/Balances.md](server/features/Balances.md) |
| Comments | [server/features/Comments.md](server/features/Comments.md) |
| Email code sign-in | [server/features/EmailAuth.md](server/features/EmailAuth.md) |
| Expenses (create/edit/list/delete/restore) | [server/features/Expenses.md](server/features/Expenses.md) |
| Friends | [server/features/Friends.md](server/features/Friends.md) |
| Exchange rates | [server/features/Fx.md](server/features/Fx.md) |
| Groups, members, invite links | [server/features/Groups.md](server/features/Groups.md) |
| Health check | [server/features/Health.md](server/features/Health.md) |
| Splitwise CSV import | [server/features/Import.md](server/features/Import.md) |
| Profile, spending rows, account deletion | [server/features/Me.md](server/features/Me.md) |
| Payments (settle up) | [server/features/Payments.md](server/features/Payments.md) |
| Ably token and pings | [server/features/Realtime.md](server/features/Realtime.md) |
| Receipts upload/serve | [server/features/Receipts.md](server/features/Receipts.md) |
| Shared server helpers (access, activity, ledger, users, idempotency) | [server/features/shared.md](server/features/shared.md) |
| Web structure, providers, routing, overlays, design tokens | [web/README.md](web/README.md) |
| A web page | [web/routes.md](web/routes.md) |
| A web component or `ui/` primitive | [web/components.md](web/components.md) |
| Web form state, `lib/` helpers, toasts, offline UI | [web/data-and-state.md](web/data-and-state.md) |
| Mobile structure, auth, navigation guard, theme, running on Android | [mobile/README.md](mobile/README.md) |
| A mobile screen or route | [mobile/screens.md](mobile/screens.md) |
| A mobile UI kit component | [mobile/ui-kit.md](mobile/ui-kit.md) |
| Mobile expense form, WhoField, settle, groups, import, spending, join | [mobile/features.md](mobile/features.md) |
| `@repo/core` functions | [packages/core.md](packages/core.md) |
| `@repo/api-client` (client, hooks, queue) | [packages/api-client.md](packages/api-client.md) |
| `@repo/validator` schemas and response types | [packages/validator.md](packages/validator.md) |
| Local setup, scripts, test suites, env var names | [ops/dev-and-testing.md](ops/dev-and-testing.md) |
| Deploying web + API to Vercel/Neon | [ops/deploy-vercel.md](ops/deploy-vercel.md) |
| Building and signing the Android app | [ops/release-android.md](ops/release-android.md) |
| Play Store listing | [ops/play-store.md](ops/play-store.md) |
| Known bugs, UX issues, missing features, cleanup | [audits/backlog.md](audits/backlog.md) |

## Product and design references
- [product/spec.md](product/spec.md): the original full spec (section numbers like "§5" in code comments point here; parts are outdated, e.g. passwords were replaced by email codes).
- [product/splitwise-features.md](product/splitwise-features.md): Splitwise feature inventory.
- [product/design-system.md](product/design-system.md): colours, type, components (source for web `globals.css` and mobile `ui/theme.ts`).
- [product/retromobi-blueprint.md](product/retromobi-blueprint.md): mobile design blueprint.
- Older audits: [audits/ui-audit-web.md](audits/ui-audit-web.md), [audits/ui-audit-mobile.md](audits/ui-audit-mobile.md).

## Gotchas
- `apps/web/AGENTS.md`: this Next.js version has breaking changes; read `apps/web/node_modules/next/dist/docs/` before using a Next API.
- The docs describe the code as of the "Last verified" date; if code and doc disagree, trust the code and fix the doc.

## Known issues
See [audits/backlog.md](audits/backlog.md).
