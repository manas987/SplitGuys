# Dev setup and testing

> Local setup, scripts, the turbo pipeline, every test suite, and env var names. Last verified against code: 2026-12-22.

## Files
| Path | Role |
|---|---|
| `package.json` (root) | workspaces `apps/*`, `packages/*`; scripts below; engines node ≥ 24, bun 1.3.9 |
| `turbo.json` | task graph |
| `docker-compose.yml`, `docker/init-dbs.sql` | Postgres 16 on `localhost:${DB_PORT:-5435}`, user/db `splitwise`, plus `splitwise_test` and `splitwise_e2e` (created on a fresh volume) |
| `scripts/check-file-size.ts` | fails on any `.ts/.tsx/.sql/.css` file over 300 lines (skips node_modules, .next, android, ios, .git, .turbo, .expo) |
| `apps/web/.env.example` | env var names for the web app/API (copy to `apps/web/.env`) |
| `apps/web/bunfig.toml`, `src/server/test/preload.ts` | bun test preload: requires `TEST_DATABASE_URL`, points `DATABASE_URL` at it |
| `apps/web/playwright.config.ts`, `e2e/` | Playwright e2e |
| `apps/mobile/e2e/smoke.ts` | Android smoke via adb |

## Setup
1. `bun install` at the root.
2. `cp apps/web/.env.example apps/web/.env` and fill in values (never commit `.env`, never paste its values anywhere).
3. `bun run db:up` (Docker Postgres, waits for healthy), then `bun run db:migrate` and optionally `bun run db:seed` (demo users alice/bob/carol/dave `@example.com`; refuses when `NODE_ENV=production`; TRUNCATEs every table, so dev DB only).
4. `bun run dev` → turbo runs `next dev --port 3000` (web) and `expo start --port 8190` (mobile).
5. Sign-in codes in dev without Resend: read the JSON files in `apps/web/.data/outbox/`.

## Scripts
| Where | Script | Does |
|---|---|---|
| root | `dev`, `build`, `check-types` | `turbo run <task>`; `lint` = `oxlint` over the whole repo (`.oxlintrc.json`) |
| root | `test` | `check-file-size.ts` then `turbo run test` |
| root | `check-size` | `bun scripts/check-file-size.ts` |
| root | `db:up` / `db:down` | `docker compose up -d --wait` / `down` (reset volume: `bun run db:down -- -v`) |
| root | `db:migrate`, `db:seed`, `e2e` | forward to `apps/web` |
| root | `android`, `e2e:android` | forward to `apps/mobile` |
| root | `format` | prettier on `**/*.{ts,tsx,md}` |
| `apps/web` | `dev`, `build`, `start`, `vercel-build` (migrate then build), `test` (`bun test src`), `check-types` (`tsc --noEmit`), `db:migrate`, `db:seed`, `e2e` (`playwright test`) | lint runs from the root |
| `apps/mobile` | `dev`, `android` (`expo run:android --port 8190`), `check-types`, `test` (`bun test src e2e`), `e2e:android`, `doctor` | |
| `packages/*` | `check-types`, `test` (`bun test src`) | |

## Turbo pipeline (`turbo.json`)
- `build`: depends on `^build`; inputs include `.env*`; outputs `.next/**` (minus cache/dev).
- `check-types`: depends on the same task in dependencies.
- `test`: depends on `^check-types` and its own `check-types`, never cached.
- `dev`: not cached, persistent. `envMode: "loose"`.

## Test suites
| Suite | Command | Needs |
|---|---|---|
| Everything | `bun run test` (root) | Docker Postgres up and `TEST_DATABASE_URL` set for web |
| core / validator / api-client | `bun test src` in the package (or `bunx turbo run test --filter=@repo/core`) | nothing |
| Web server + UI unit | `bun run --cwd apps/web test` | `bun run db:up`; `TEST_DATABASE_URL` (the `splitwise_test` DB); tests reset tables themselves |
| Web e2e | `bun run e2e` (first time: `cd apps/web && bunx playwright install chromium`) | `E2E_DATABASE_URL` (`splitwise_e2e`); builds and starts Next on port 3100, migrates and seeds the e2e DB, logs seed users in via outbox codes; Resend forced off |
| Mobile unit | `bun run --cwd apps/mobile test` | nothing |
| Android smoke | `bun run e2e:android` | booted emulator, dev build or release APK, API on :3000 with seeded dev DB |
| File size | `bun run check-size` | nothing |
| Types | `bun run check-types` | nothing |

## Env var names (`apps/web/.env.example`)
`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PG_POOL_MAX`, `TEST_DATABASE_URL`, `E2E_DATABASE_URL`, `APP_ORIGIN`, `RECEIPTS_DIR`, `BLOB_READ_WRITE_TOKEN`, `TRUST_PROXY`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_OUTBOX_DIR`, `NEXT_PUBLIC_PLAY_STORE_URL`, `ABLY_API_KEY`. Schema and defaults: `apps/web/src/server/env.ts`. `server/test/envDrift.test.ts` fails if apps/web reads an env var that `.env.example` does not document.

Mobile build-time: `EXPO_PUBLIC_API_URL`, `SPLITWISE_LOCAL_BUILD` (see `apps/mobile/src/env.ts`, [release-android.md](release-android.md)). Vercel-provided: `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL`, `VERCEL_BRANCH_URL` (origin allow-list).

## Rules and invariants
- TDD: write the failing test first.
- Every source file ≤ 300 lines (`check-size` runs first in `bun run test`).
- Tests never touch the dev DB (preload throws without `TEST_DATABASE_URL`).
- Never run `db:seed` or migrations against production from a laptop; deploys migrate themselves ([deploy-vercel.md](deploy-vercel.md)).

## Gotchas
- Lint: `bun run lint` (oxlint, correctness + react + react-hooks). React-Compiler advisories (`purity`, `refs`, `set-state-in-effect`, `static-components`) are warnings; comma expressions are house style, so `no-unused-expressions` is off; `_`-prefixed names are allowed unused. Mobile keeps the per-icon `lucide-react-native` import rule.
- CI: `.github/workflows/ci.yml` runs lint, check-size, check-types and `bun run test` on pushes to main and PRs (Postgres service on 5435, `.env.example` copied to `.env`). Still run them locally before pushing.
- Timer tests use `jest.useFakeTimers()` from `bun:test`; race tests use fixtures `waitForLockWaiters` (throws if nothing blocked).
- `@types/bun` and the TanStack persist packages are pinned exact.
- E2E journeys (invite join, offline queue, friend → split → settle, CSV upload) live in `e2e/journeys.e2e.ts`.

## Known issues
None.
