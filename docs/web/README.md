# Web app (structure)

> Next.js 16 App Router UI in `apps/web/src` (the same app also serves the API, see [../server/README.md](../server/README.md)). Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/web/src/app/layout.tsx` | root layout: fonts (Inter, Inter Tight, Lora italic, JetBrains Mono, Beth Ellen), theme script before paint, `<Providers>` |
| `apps/web/src/app/providers.tsx` | QueryClient (`queryDefaults`), `registerQueue`, localStorage persister, `ApiProvider`, service worker in production |
| `apps/web/src/app/(app)/layout.tsx` | signed-in shell: reads the `sg_sidebar` cookie, renders `AppShell` |
| `apps/web/src/app/(auth)/layout.tsx` | sign-in split screen with `Landscape` |
| `apps/web/src/app/**/page.tsx` | thin pages: metadata + one view ([routes.md](routes.md)) |
| `apps/web/src/views/*View.tsx` | page bodies (client components) |
| `apps/web/src/components/` | app components, `ui/` primitives, `import/`, `landing/` ([components.md](components.md)) |
| `apps/web/src/lib/` | api instance, formatting, split form state, toasts, URL params ([data-and-state.md](data-and-state.md)) |
| `apps/web/src/proxy.ts` | Next 16 proxy (middleware): redirects by cookie presence |
| `apps/web/src/app/globals.css` | Tailwind v4 + design tokens (light, dark, `@theme inline`) |
| `apps/web/src/app/manifest.ts`, `public/sw.js`, `public/*.png` | PWA manifest, offline shell, icons |
| `apps/web/next.config.ts` | CSP and security headers, `transpilePackages` for `@repo/*` |
| `apps/web/AGENTS.md` | warning: Next.js version has breaking changes; read `node_modules/next/dist/docs/` first |

## How it works
### Providers
`RootLayout` → `Providers` (`PersistQueryClientProvider` with `persistOptions(localStorage)`; `onSuccess` → `onRestored`) → `ApiProvider(api)` where `api = createApi({baseUrl: "", credentials: "include", onUnauthorized: toLogin})` (`lib/api.ts`). Offline behaviour: [../architecture/offline-and-sync.md](../architecture/offline-and-sync.md).

### Routing and auth
- Public: `/` (landing, `?deleted=1` banner), `/login`, `/signup` (redirects to `/login`), `/privacy`, `/download`, `/delete-account`, 404.
- `proxy.ts`: for `/dashboard`, `/activity`, `/expenses`, `/groups`, `/friends`, `/account`, `/import`, `/spending`, `/join` without the `sw_session` cookie → `/login?next=<path+search>`; `/login` with the cookie → `/dashboard`. Presence only; the API validates. A 401 from the API calls `toLogin()` (and the server clears a dead cookie).
- `AuthForm` (`views/AuthForm.tsx`): email → `useAuthStart`; code (+ name if `newUser`) → `useVerifyCode` with `client: "web"`; then `router` to `safeNext(?next)`.

### App shell
`AppShell` (`components/AppShell.tsx`): `Sidebar` (≥lg 248 px, collapsible to the 72 px md rail; Cmd/Ctrl+B; state in cookie `sg_sidebar`), `MobileNav` (<md floating pill: Home, Friends, centre FAB, Groups, Activity; Account via the Dashboard avatar), `OfflineBanner`, `Overlays`, `Toaster`, and one `useLiveSync`. The "Add" button pushes `?add=1` plus `groupId`/`friendId` taken from the current `/groups/:id` or `/friends/:id` path. Nav items: `components/nav.ts` `NAV`.

### Overlays via query params
`components/Overlays.tsx` renders at most one overlay from the URL (`lib/useQueryParam.ts`). Opening pushes one history entry, switching overlays replaces it, closing goes back over it (`overlayNav`), so browser Back never reopens a closed overlay; a deep-linked overlay closes with `replace`.
| Param | Overlay |
|---|---|
| `?add=1[&groupId=|&friendId=]` | `AddExpenseModal` (new) |
| `?edit=<expenseId>` | `AddExpenseModal` (edit); closing returns to `?expense=<id>` |
| `?expense=<id>` | `ExpenseDrawer` |
| `?settle=1[&groupId|&friendId][&from&to&currency&amount]` | `SettleUpModal` (preset when all four are given) |
Key `N` (outside inputs, no dialog open) opens `?add=1`. `closeOverlay` nulls every key in `OVERLAY_KEYS`. Pages also use `?new=1` (new group dialog) and `?invite=1` (add friend dialog).

### Design tokens and theme
- `globals.css`: CSS variables `--bg`, `--bg-subtle`, `--surface`, `--surface-raised`, `--border(-strong)`, `--text(-muted|-faint)`, `--ink`, `--on-ink`, `--owed(-bg|-display)`, `--owe(-bg|-display)`, `--settled`, `--accent`, `--danger(-bg)`, `--warning-bg`, `--ease`, landscape `--art-*`; mapped to Tailwind via `@theme inline`.
- Dark mode applies only inside the app (`:root:has([data-app])`), from `prefers-color-scheme` unless `data-theme` is set; Account → Light/Dark/System writes `localStorage.theme`, applied by the inline script in `layout.tsx` before paint. Public pages stay light.
- Balances are always number + words, never colour alone (`BalanceBadge`). Full spec: [../product/design-system.md](../product/design-system.md).

## Rules and invariants
- Pages stay thin; logic goes in views, components and `lib/`, every file ≤ 300 lines.
- All data goes through `@repo/api-client/react` hooks (no direct fetch except `lib/api.ts`).
- The expense form logic is `@repo/core` `expenseForm.ts` (shared with mobile); money goes through `parseMoney`, never `Number()`.
- Use `useHeld`-wrapped hooks (built in) so SSR and first client render match.

## Tests
Component and lib tests with `bun test` (`components/*.test.tsx`, `lib/*.test.ts`, `views/*.test.tsx`, `app/contrast.test.ts`, `app/manifest.test.ts`, `proxy.test.ts`, `copy.test.ts`). Playwright e2e in `apps/web/e2e/*.e2e.ts` (test ids in `e2e/TESTIDS.md`). See [../ops/dev-and-testing.md](../ops/dev-and-testing.md).

## Gotchas
- `?new=1` / `?invite=1` open once and are then dropped from the URL (`useOnceParam`).
- Lint: `bun run lint` at the repo root (oxlint).
- Next APIs differ from older versions: middleware is `proxy.ts` exporting `proxy`.

## Known issues
CSP still allows `unsafe-inline` (T-08, skipped by choice).
