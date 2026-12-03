# Retromobi conventions to copy (source: ~/Desktop/projects/Retromobi)

## Root
- bun 1.4.2 workspaces ["apps/*","packages/*"], bun.lock, bunfig.toml `[install] linker = "hoisted"` (required for Expo native modules). engines node >=24.
- root devDeps: turbo ^2.11.4, typescript 7.0.2, prettier 3.9.6 (defaults).
- scripts: build/dev/lint/check-types/test = `turbo run X`; format = prettier.
- turbo.json: build dependsOn ^build, outputs .next/**; lint/check-types dependsOn ^; dev persistent no-cache; test dependsOn ^check-types no-cache.
- .gitignore: .env* (keep .env.example), expo android/ ios/ folders.

## Web (Retromobi: Next 16.5.0, React 19.3.0, Tailwind 4, shadcn/Radix, react-query ^5.104, zod ^4.6.7)
- src/app/<route>/page.tsx = thin wrapper that renders a view from src/views/.
- src/views/*.tsx pages; src/components/*.tsx; src/components/ui/ shadcn lowercase.
- src/lib/ flat: api.ts (fetch + react-query hooks), env.ts (zod env), types.ts, cn.ts, useX.ts hooks.
- alias @/* -> src/*. next.config: output standalone, transpilePackages for @repo/*.

## Backend (Retromobi used separate Express — SPLITWISE DEVIATES: use Next.js route handlers in apps/web)
Keep the layering per feature:
- src/server/features/<Feature>/ : handlers.ts (thin, called by src/app/api/**/route.ts), <feature>Service.ts (logic, takes db pool first arg), schema re-exported from @repo/validator, co-located *.test.ts
- src/server/db/: client.ts (pg Pool), migrate.ts, migrations/NNNN_name.sql (raw SQL, no ORM), seed.
- src/server/middleware-ish helpers: requireAuth, validate, rateLimit, errorHandler (as wrapper fns for route handlers).
- src/server/lib/: pure domain helpers. providers/: vendor wrappers with dev stubs when env blank.
- test/: preload.ts, fixtures.ts, envDrift.test.ts (every env read must be in .env.example).
- Postgres 16 via docker-compose (postgres:16-alpine). TEST_DATABASE_URL for tests.
- Auth: JWT access token as Bearer header (mobile) — web may use httpOnly cookie carrying same JWT.

## Mobile (Retromobi: Expo ~58.1.0, expo-router ~58.0.33, RN 0.88.1, React 19.3.0, react-query ^5.107, reanimated 4.7.1, lucide-react-native)
- src/app/ expo-router routes (_layout.tsx, (tabs), (auth) groups).
- src/features/<domain>/ screens+components+logic, co-located tests.
- src/state/ context providers + react-query setup (no redux/zustand).
- src/ui/ app-only UI; src/env.ts reads EXPO_PUBLIC_* via readEnv.
- app.config.ts, eas.json, eslint.config.js (eslint-config-expo flat).

## Packages (@repo/*, "workspace:*", raw TS, main -> src/index.ts, no build)
- @repo/validator: zod schemas, one file per domain src/schemas/, subpath exports (@repo/validator/expenses).
- @repo/mobile-shared (Splitwise: maybe @repo/api-client + @repo/core): api client (ApiError, NetworkError, session), ui, theme.

## Testing
- bun test everywhere (bun:test imports). Co-located x.test.ts. No __tests__ dirs.
- Web component tests via react-dom/server renderToStaticMarkup.
- Backend tests hit real Postgres (TEST_DATABASE_URL), preload in bunfig.toml.

## Conventions
- Files: aim < 300 lines (Retromobi max ~800; we are stricter). Components PascalCase.tsx, lib camelCase.ts.
- tsconfig per app strict + noUncheckedIndexedAccess, verbatimModuleSyntax, moduleResolution bundler, types ["bun"]. Mobile extends expo/tsconfig.base.
- Env zod-validated at startup. Comments explain why. `ponytail:` comments mark deliberate shortcuts.
