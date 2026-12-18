# SplitGuys

Open-source Splitwise clone. Bun + turbo monorepo:
- `apps/web`: Next.js 16 web app **and** the REST API (`src/app/api/**/route.ts` → `src/server`), deployed on Vercel with Neon Postgres.
- `apps/mobile`: Expo / React Native Android app.
- `packages/core` (money, splits, balances), `packages/api-client` (fetch + React Query, offline queue, live sync), `packages/validator` (zod schemas, response types).

**Start at [docs/README.md](docs/README.md)**: it maps every area to one small doc. Read only the doc for your area, then check its backlog IDs in `docs/audits/backlog.md`.

## Hard rules
- TDD: write the failing test first, then the code.
- Every source file ≤ 300 lines (`bun run check-size`; `.ts/.tsx/.sql/.css`). Split rather than grow.
- Money is `bigint` minor units end to end; strings on the wire; never `Number()`/floats (FX display is the only exception, in `packages/core/src/fx.ts`).
- Never print, copy or commit secrets from `apps/web/.env` (or any `.env`). Use `apps/web/.env.example` for names.
- Never seed, migrate by hand, or write to the production database. `db:seed` truncates every table.
- Commit messages end with: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Push with: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push`
- `apps/web/AGENTS.md`: this Next.js version has breaking changes. Read `apps/web/node_modules/next/dist/docs/` before using any Next API (middleware is `src/proxy.ts`).
- When you change behaviour, update the matching doc under `docs/` (and its "Last verified" date) and the backlog row (`docs/audits/backlog.md`) in the same change.

## Key commands (repo root)
```
bun install
bun run db:up            # Docker Postgres on :5435 (dev, test, e2e DBs)
bun run db:migrate       # apps/web migrations
bun run dev              # web on :3000, Expo on :8190
bun run test             # check-size + every workspace's tests (web needs TEST_DATABASE_URL)
bun run check-size
bun run check-types
bun run lint             # oxlint
bun run e2e              # Playwright (needs E2E_DATABASE_URL)
bun run android          # expo run:android (or: cd apps/mobile && bunx expo run:android)
```
Details: [docs/ops/dev-and-testing.md](docs/ops/dev-and-testing.md). Release: [docs/ops/release-android.md](docs/ops/release-android.md), [docs/ops/deploy-vercel.md](docs/ops/deploy-vercel.md).

## Notes
- CI (`.github/workflows/ci.yml`) runs lint, check-size, check-types and tests; still run them before pushing.
- Lint: `bun run lint` (oxlint, config in `.oxlintrc.json`).
- During UI work, rely on hot reload; don't rebuild the APK or run the full suite after every small change.
