# SplitGuys — Build Spec (source of truth)

Read with: `docs/retromobi-blueprint.md` (conventions), `docs/splitwise-features.md` (reference product research), `docs/design-system.md` (UI).
Where this spec and those docs disagree, **this spec wins**. Changing the spec is the orchestrator's job, never an agent's.

Global rules:
- Hard cap **300 lines per file** (target < 200). `bun run check-size` enforces it on every `.ts/.tsx/.sql/.css` outside `node_modules`, `.next`, `android`, `ios`; it runs first in `bun run test`.
- Money is **integer minor units as `bigint`** in code (Postgres `bigint`) and **decimal-integer strings** on the wire (`"1234"` = $12.34). No floats and no `number` anywhere in money paths. See §4.1 for the end-to-end rule.
- TDD: each agent writes the failing test first, **runs it and sees red for the right reason**, then implements until green. Tests are `bun:test`, co-located as `x.test.ts`.
- IDs are UUIDs (`gen_random_uuid()`): unguessable, so an id leak doesn't enable enumeration.
- JSON is camelCase; SQL is snake_case. Dates are `YYYY-MM-DD` strings (expense date); timestamps are ISO strings.
- MVP excludes (LATER): password reset, email verification, group invite links, notification read state, recurring, itemized, OCR, CSV export, OAuth, **FX conversion** (balances are shown per currency, never converted), payment editing (delete + re-record instead), avatars.

---

## 1. Folder tree

```
Splitwise/   (repo folder; product is SplitGuys)
├── package.json  bun.lock  bunfig.toml  turbo.json  tsconfig.base.json  README.md   (prettier: defaults)
├── .gitignore  docker-compose.yml  docker/init-dbs.sql
├── scripts/check-file-size.ts            # exits 1 listing every source file > 300 lines
├── docs/ (spec.md, blueprint, features, design-system)
├── packages/
│   ├── core/            # @repo/core — pure TS domain logic, zero deps (imports nothing from @repo/*)
│   │   └── src/ index.ts types.ts errors.ts money.ts currencies.ts categories.ts
│   │            allocate.ts splits.ts debts.ts balances.ts   (+ *.test.ts for each logic file)
│   ├── validator/       # @repo/validator — zod request schemas + response TS types; depends on @repo/core
│   │   └── src/ index.ts common.ts auth.ts friends.ts groups.ts expenses.ts comments.ts
│   │            responses.ts  (+ *.test.ts for each schema file)
│   └── api-client/      # @repo/api-client — fetch client + react-query hooks (web AND mobile)
│       └── src/ index.ts client.ts client.test.ts errors.ts endpoints.ts keys.ts
│                react/ index.ts ApiProvider.tsx queries.ts mutations.ts
├── apps/
│   ├── web/             # Next.js 16: UI + API (route handlers, Node runtime)
│   │   ├── package.json next.config.ts tsconfig.json bunfig.toml postcss.config.mjs .env.example
│   │   ├── playwright.config.ts  e2e/ global-setup.ts auth.e2e.ts groups.e2e.ts expenses.e2e.ts
│   │   │                          settle.e2e.ts receipts.e2e.ts activity.e2e.ts helpers.ts
│   │   └── src/
│   │       ├── proxy.ts                         # Next 16 proxy: redirect to /login if no cookie
│   │       ├── app/
│   │       │   ├── layout.tsx globals.css providers.tsx page.tsx (landing)
│   │       │   ├── (auth)/login/page.tsx (auth)/signup/page.tsx (auth)/layout.tsx
│   │       │   ├── (app)/layout.tsx (AppShell) dashboard/ activity/ expenses/ groups/ groups/[id]/
│   │       │   │        groups/[id]/settings/ friends/ friends/[id]/ account/   (each page.tsx)
│   │       │   └── api/ (see §5)  auth/signup/route.ts auth/login/route.ts auth/logout/route.ts
│   │       │        auth/forgot-password/route.ts auth/reset-password/route.ts
│   │       │        me/route.ts friends/route.ts friends/[userId]/route.ts groups/route.ts
│   │       │        groups/[id]/route.ts groups/[id]/restore/route.ts groups/[id]/members/route.ts
│   │       │        groups/[id]/members/[userId]/route.ts expenses/route.ts expenses/[id]/route.ts
│   │       │        expenses/[id]/restore/route.ts expenses/[id]/comments/route.ts
│   │       │        expenses/[id]/receipt/route.ts payments/route.ts comments/[id]/route.ts
│   │       │        receipts/[id]/route.ts balances/route.ts activity/route.ts health/route.ts
│   │       ├── views/      DashboardView.tsx GroupView.tsx ... (one per page, page.tsx renders it)
│   │       ├── components/ AppShell.tsx Sidebar.tsx AddExpenseModal.tsx SplitEditor.tsx
│   │       │               ExpenseDrawer.tsx SettleUpModal.tsx BalanceBadge.tsx MoneyText.tsx
│   │       │               ExpenseRow.tsx Avatar.tsx EmptyState.tsx ... ui/ (shadcn: button.tsx dialog.tsx ...)
│   │       ├── lib/        api.ts (web createApi instance) cn.ts useQueryParam.ts
│   │       └── server/
│   │           ├── env.ts env.test.ts
│   │           ├── db/ client.ts migrate.ts seed.ts migrations/0001_init.sql 0002_password_resets.sql 0003_rate_limits.sql fixtures/receipt.jpg
│   │           ├── http/ route.ts route.test.ts errors.ts auth.ts cookies.ts pagination.ts json.ts
│   │           ├── security/ password.ts session.ts rateLimit.ts origin.ts sniffImage.ts authz.test.ts (+ tests)
│   │           ├── storage.ts                  # receipts: Vercel Blob (private) if BLOB_READ_WRITE_TOKEN, else local disk
│   │           ├── mail/ mail.ts mail.test.ts   # sendMail: Resend or JSON outbox (§9)
│   │           ├── features/<Feature>/  handlers.ts <feature>Service.ts <feature>Service.test.ts
│   │           │     Auth Me Friends Groups Expenses Payments Comments Receipts Balances Activity
│   │           └── test/ preload.ts fixtures.ts envDrift.test.ts
│   └── mobile/          # Expo SDK 58 + expo-router, built locally as a dev build (no EAS)
│       ├── package.json app.config.ts tsconfig.json eslint.config.js   (no metro.config.js: SDK 58 handles monorepos)
│       ├── e2e/ smoke.ts  adb.ts  adb.test.ts                 # adb-driven emulator smoke
│       └── src/
│           ├── app/   (route tree in §7)
│           ├── features/ auth/ home/ groups/ friends/ expenses/ settle/ activity/ account/
│           ├── state/  AuthProvider.tsx tokenStore.ts queryClient.ts
│           ├── ui/     theme.ts Button.tsx Input.tsx ListRow.tsx BalanceBadge.tsx Avatar.tsx Screen.tsx ...
│           └── env.ts env.test.ts
```

Package conventions: `"private": true`, `"type": "module"`, `"main"/"types": "src/index.ts"`, deps `"workspace:*"`, raw TS (no build). Subpath exports in validator (`@repo/validator/expenses`) and api-client (`@repo/api-client/react`). `next.config.ts` lists all three in `transpilePackages`.
Workspace dependency graph is acyclic: `core ← validator ← api-client ← {web, mobile}`. Core never imports validator; validator's schemas are checked against core's input types (§5).
Design tokens: no shared package. `design-system.md` is the source; web copies them into `globals.css` (CSS vars + Tailwind `@theme`), mobile into `src/ui/theme.ts`. `// ponytail: two copies of ~30 values; extract a package if they drift`.

---

## 2. Dependencies (exact) and environment

Root `package.json`: workspaces `["apps/*","packages/*"]`; `engines.node ">=24"`; `devEngines.packageManager {bun, 1.3.9}` (the local bun; Retromobi's 1.4.2 is not installed); devDeps `turbo ^2.11.4`, `typescript 7.0.2`, `prettier 3.9.6`. Scripts:

| script | command |
|---|---|
| `dev` | `turbo run dev` (web `next dev` :3000 + mobile `expo start` :8190) |
| `build` · `lint` · `check-types` | `turbo run X` |
| `test` | `bun scripts/check-file-size.ts && turbo run test` |
| `check-size` | `bun scripts/check-file-size.ts` |
| `db:up` · `db:down` | `docker compose up -d --wait` · `docker compose down` |
| `db:migrate` · `db:seed` | `bun run --cwd apps/web db:migrate` · `... db:seed` |
| `e2e` | `bun run --cwd apps/web e2e` |
| `android` · `e2e:android` | `bun run --cwd apps/mobile android` · `... e2e:android` |
| `format` | `prettier --write "**/*.{ts,tsx,md}"` |

`bunfig.toml`: `[install] linker = "hoisted"` (Expo native build needs exactly one copy of each native module). `turbo.json`: copy Retromobi's verbatim plus `"envMode": "loose"` (turbo 2's strict mode would strip `DATABASE_URL` etc. from tasks).

| Workspace | dependencies | devDependencies |
|---|---|---|
| packages/core | — | `@types/bun latest` |
| packages/validator | `zod ^4.6.7`, `@repo/core` | `@types/bun latest` |
| packages/api-client | `@repo/validator`, `@repo/core` ; peer: `@tanstack/react-query *`, `react *` | `@types/bun latest`, `@types/react ~19.3.0`, `@tanstack/react-query ^5.107.1`, `react 19.3.0` (same versions as apps ⇒ hoisted to one copy) |
| apps/web | `next 16.5.0`, `react 19.3.0`, `react-dom 19.3.0`, `@tanstack/react-query ^5.107.1`, `zod ^4.6.7`, `pg ^8.23.1`, `radix-ui ^1.8.1`, `class-variance-authority ^0.7.1`, `clsx ^2.1.1`, `tailwind-merge ^3.7.0`, `tailwindcss ^4.1.11`, `tw-animate-css ^1.4.0`, `lucide-react ^1.57.0`, all three `@repo/*` | `@tailwindcss/postcss ^4.1.11`, `@types/pg ^8.23.1`, `@types/bun latest`, `@types/react ^19`, `@types/react-dom ^19`, `@playwright/test ^1.57.0`, `typescript 7.0.2` |
| apps/mobile | `expo ~58.1.0`, `expo-router ~58.0.33`, `react 19.3.0`, `react-native 0.88.2`, `@tanstack/react-query ^5.107.1`, `zod ^4.6.7`, `expo-secure-store ~58.0.3`, `expo-image-picker ~58.0.10`, `expo-image ~58.0.19`, `expo-constants ~58.0.16`, `expo-linking ~58.0.17`, `expo-font ~58.0.12`, `expo-splash-screen ~58.0.15`, `expo-status-bar ~58.0.5`, `expo-system-ui ~58.0.7`, `expo-dev-client ~58.0.22`, `react-native-gesture-handler ~3.3.0`, `react-native-reanimated 4.7.1`, `react-native-worklets 0.13.0`, `react-native-safe-area-context ~5.11.1`, `react-native-screens ~4.31.0`, `react-native-svg 15.16.0`, `lucide-react-native ^1.73.0`, `@expo-google-fonts/inter ^0.4.3`, `@expo-google-fonts/instrument-serif ^0.4.1` (both via `bunx expo install`), all three `@repo/*` | `@types/react ~19.3.0`, `typescript ~6.0.3`, `eslint ^9.0.0`, `eslint-config-expo ~58.0.4`, `@types/bun latest` |

Versions are the set Retromobi runs today, bumped where `expo install --check` required (Expo 58.1 / RN 0.88.2 / screens 4.31 / React 19.3.0 / reanimated 4.7.1 + worklets 0.13.0); `bunx expo install --check` must report no mismatches after install.
Why: react-query and react are identical in every workspace so hoisting yields one copy (shared hooks need one QueryClient context). **Passwords use `node:crypto` scrypt** (works identically in Node — where `next dev` runs route handlers — and in `bun test`), so there is no native module, no `serverExternalPackages` entry, no JWT library. No ORM (raw SQL via `pg`), no state lib, no date lib (`Intl.DateTimeFormat`/`Intl.RelativeTimeFormat`), no bottom-sheet lib (expo-router modals), no toast lib, no haptics.

**After phase 1a, agents never edit any `package.json`, `bun.lock` or `bunfig.toml`, and never run `bun add`/`bun install <pkg>`.** Need a dependency → report it to the orchestrator (name, version, why); the orchestrator alone installs it between phases.

Env files live **per app** (Next and bun test load `.env` from `apps/web`, Expo from `apps/mobile`; neither reads the repo root).
`apps/web/.env.example` (copy to `apps/web/.env`; every `process.env` read in apps/web must appear here — `envDrift.test.ts`):
```
DATABASE_URL=postgres://splitwise:splitwise@localhost:5435/splitwise
DATABASE_URL_UNPOOLED=               # direct URL for migrations (Neon on Vercel); blank = DATABASE_URL
PG_POOL_MAX=5                        # connections per instance
TEST_DATABASE_URL=postgres://splitwise:splitwise@localhost:5435/splitwise_test
E2E_DATABASE_URL=postgres://splitwise:splitwise@localhost:5435/splitwise_e2e
APP_ORIGIN=http://localhost:3000
RECEIPTS_DIR=./.data/receipts
BLOB_READ_WRITE_TOKEN=               # set = receipts in Vercel Blob (private store); blank = disk
TRUST_PROXY=false                    # true on Vercel
RESEND_API_KEY=                      # blank = no Resend
MAIL_FROM=SplitGuys <no-reply@example.com>
MAIL_OUTBOX_DIR=./.data/outbox       # unset in production = no outbox files
NEXT_PUBLIC_PLAY_STORE_URL=          # Google Play badge on the download page; blank = none
```
Deploy: Vercel + Neon + Vercel Blob, see `docs/deploy-vercel.md`. `db/client.ts` pool: `max = PG_POOL_MAX`, `idleTimeoutMillis 10s`, TLS unless the host is localhost (an `sslmode` in the URL wins). `vercel-build` = migrate (against `DATABASE_URL_UNPOOLED || DATABASE_URL`, serialized by `pg_advisory_xact_lock` inside each migration's transaction, which re-checks `schema_migrations`; works through pgbouncer) then `next build`.
Mobile: `src/env.ts` reads `EXPO_PUBLIC_API_URL`, defaulting to `http://10.0.2.2:3000` (Android emulator → host loopback), so no mobile `.env` is required. Physical device: `EXPO_PUBLIC_API_URL=http://<lan-ip>:3000 bun run android`.
`docker-compose.yml`: `postgres:16-alpine`, user/pass/db `splitwise`, port `${DB_PORT:-5435}:5432`, healthcheck `pg_isready -U splitwise`, volume `splitwise_pgdata`, `./docker/init-dbs.sql` mounted into `/docker-entrypoint-initdb.d/` creates `splitwise_test` and `splitwise_e2e` (runs only on a fresh volume — README says `bun run db:down -v` to reset).

---

## 3. Database (`apps/web/src/server/db/migrations/0001_init.sql`)

`migrate.ts` (CLI `bun src/server/db/migrate.ts` and exported `migrate(pool)`) applies files in `migrations/` in name order, each in one transaction, recording them in `schema_migrations(name text primary key, applied_at timestamptz default now())`.
`db/client.ts`: one `pg.Pool` cached on `globalThis` (survives Next HMR), created lazily from `env().DATABASE_URL`; `withTx(fn)`. **Never** install a `types.setTypeParser` for int8/numeric — `pg` returns `bigint` and `SUM()` as strings, which mappers turn into `BigInt(...)`.
Currencies and categories are code constants in `@repo/core`, validated by zod; the DB only checks shape.

```sql
CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email            text NOT NULL CHECK (email = lower(email) AND char_length(email) <= 254),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  password_hash    text,                                     -- NULL = invited placeholder
  status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','deleted')),  -- 'deleted' added in 0004
  default_currency text NOT NULL DEFAULT 'USD' CHECK (default_currency ~ '^[A-Z]{3}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'active') = (password_hash IS NOT NULL))
);
CREATE UNIQUE INDEX users_email_key ON users (email);

CREATE TABLE sessions (                  -- opaque bearer tokens; only the SHA-256 is stored
  token_hash bytea PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- 0002_password_resets.sql: one-time reset tokens (32 random bytes base64url); only the SHA-256 is stored
CREATE TABLE password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL,   -- created_at + 1 hour
  used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_resets_user_idx ON password_resets (user_id);

-- 0003_rate_limits.sql: fixed-window counters shared by every instance (rate limits + login failures)
CREATE TABLE rate_limits (key text PRIMARY KEY, reset_at timestamptz NOT NULL, count int NOT NULL);
CREATE INDEX rate_limits_reset_at_idx ON rate_limits (reset_at);

-- 0004_deleted_users.sql: users.status also allows 'deleted' (anonymized: name 'Deleted user',
-- email 'deleted+<id>@invalid', no password)

CREATE TABLE friendships (               -- one row per unordered pair
  user_low   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_low, user_high),
  CHECK (user_low < user_high)
);
CREATE INDEX friendships_high_idx ON friendships (user_high);

CREATE TABLE groups (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  type             text NOT NULL DEFAULT 'other' CHECK (type IN ('home','trip','couple','other')),
  simplify_debts   boolean NOT NULL DEFAULT true,
  default_currency text NOT NULL CHECK (default_currency ~ '^[A-Z]{3}$'),
  created_by       uuid NOT NULL REFERENCES users(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz,
  deleted_by       uuid REFERENCES users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);

CREATE TABLE group_members (
  group_id  uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user_idx ON group_members (user_id);

CREATE TABLE expenses (                  -- payments are expenses with is_payment = true
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id      uuid REFERENCES groups(id),                 -- NULL = non-group (friends) expense
  description   text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 140),
  details       text CHECK (char_length(details) <= 2000),
  category      text NOT NULL DEFAULT 'general',            -- validated against @repo/core CATEGORIES
  amount_minor  bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 100000000000),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  date          date NOT NULL,
  is_payment    boolean NOT NULL DEFAULT false,
  split_type    text NOT NULL CHECK (split_type IN ('equal','exact','percent','shares','adjustment','payment')),
  split_input   jsonb NOT NULL,          -- raw {payers, split} as submitted (money as strings), to re-open the editor
  created_by    uuid NOT NULL REFERENCES users(id),
  updated_by    uuid NOT NULL REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  deleted_by    uuid REFERENCES users(id),
  CHECK (is_payment = (split_type = 'payment')),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE INDEX expenses_group_date_idx ON expenses (group_id, date DESC, id DESC);

CREATE TABLE expense_shares (
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id),
  paid_minor bigint NOT NULL DEFAULT 0 CHECK (paid_minor >= 0),
  owed_minor bigint NOT NULL DEFAULT 0 CHECK (owed_minor >= 0),
  PRIMARY KEY (expense_id, user_id),
  CHECK (paid_minor > 0 OR owed_minor > 0)
);
CREATE INDEX expense_shares_user_idx ON expense_shares (user_id, expense_id);

-- Σpaid = Σowed = amount, checked at COMMIT so expense + shares can be written in any order.
CREATE FUNCTION check_expense_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid uuid;
BEGIN
  IF TG_TABLE_NAME = 'expenses' THEN eid := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN eid := OLD.expense_id;
  ELSE eid := NEW.expense_id; END IF;
  PERFORM 1 FROM expenses e WHERE e.id = eid AND (
    e.amount_minor <> (SELECT coalesce(sum(paid_minor), 0) FROM expense_shares WHERE expense_id = eid) OR
    e.amount_minor <> (SELECT coalesce(sum(owed_minor), 0) FROM expense_shares WHERE expense_id = eid));
  IF FOUND THEN
    RAISE EXCEPTION 'expense % shares do not sum to amount', eid USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER expense_shares_balanced AFTER INSERT OR UPDATE OR DELETE ON expense_shares
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balanced();
CREATE CONSTRAINT TRIGGER expenses_balanced AFTER INSERT OR UPDATE OF amount_minor ON expenses
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_expense_balanced();

CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id    uuid REFERENCES users(id),                     -- NULL for system comments
  kind       text NOT NULL CHECK (kind IN ('user','system')),
  content    text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK ((kind = 'user') = (user_id IS NOT NULL))
);
CREATE INDEX comments_expense_idx ON comments (expense_id, created_at);

CREATE TABLE receipts (                  -- one receipt per expense; replacing deletes the old row+file
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id  uuid NOT NULL UNIQUE REFERENCES expenses(id) ON DELETE CASCADE,
  storage_key text NOT NULL UNIQUE,      -- server-generated '<uuid>.<ext>', never user input
  mime_type   text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  size_bytes  integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  uploaded_by uuid NOT NULL REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE activities (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id   uuid NOT NULL REFERENCES users(id),
  type       text NOT NULL CHECK (type IN (
    'expense_created','expense_updated','expense_deleted','expense_restored','payment_created',
    'comment_created','group_created','group_updated','group_deleted','group_restored',
    'member_added','member_removed','friend_added','friend_removed')),
  group_id   uuid REFERENCES groups(id) ON DELETE CASCADE,
  expense_id uuid REFERENCES expenses(id) ON DELETE CASCADE,
  payload    jsonb NOT NULL DEFAULT '{}',  -- {description, amountMinor:"1234", currencyCode, netByUser:{id:"-500"}, ...}
  visible_to uuid[] NOT NULL,              -- snapshot of who sees it, computed at write time
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activities_visible_idx ON activities USING gin (visible_to);   -- query with visible_to @> ARRAY[$me]::uuid[]
CREATE INDEX activities_created_idx ON activities (created_at DESC, id DESC);
```

Rules on top of SQL:
- Every write that touches more than one row (expense + shares + activity, member removal) runs in one `withTx`.
- Soft-deleted expenses and expenses of soft-deleted groups are **excluded from balances**; they still show in lists with `deletedAt`.
- Expense update = `UPDATE expenses` + `DELETE FROM expense_shares WHERE expense_id` + re-insert (full replace).
- Invited user claims: `signup` with an email that has `status='invited'` sets name/password/status on that row (balances carry over). `// ponytail: no email verification, so whoever signs up first with that address inherits the placeholder's groups; add verification before public deploy.`

---

## 4. Domain logic — `@repo/core` (pure, no I/O, shared by server/web/mobile)

### 4.1 Money representation (end to end)
| Layer | Type | Rule |
|---|---|---|
| Postgres | `bigint` | `amount_minor`, `paid_minor`, `owed_minor` |
| `pg` result | `string` | default int8/numeric parsing; mapper does `BigInt(row.x)` |
| core / services | `bigint` | all arithmetic in `bigint`; `Number()` on money is a review-blocker |
| JSON response | `string` | `route()` serializes with a replacer `(_, v) => typeof v === 'bigint' ? v.toString() : v` (`http/json.ts`), so a forgotten conversion can't throw `TypeError: Do not know how to serialize a BigInt`. Response types declare money as `string` |
| JSON request | `string` | validator `MinorString` regex, transformed to `bigint` (so `z.input` = string for clients, `z.output` = bigint for the server) |
| api-client / UI | `string` → `bigint` | UI calls `toMinor(s)` (= `BigInt(s)`) or passes the string to `formatMoney`, which accepts `bigint \| string`. Hermes (RN 0.88) and all target browsers support `BigInt` |
| jsonb (`split_input`, `payload`) | `string` | stored exactly as submitted/serialized |
Non-money integers (basis points 0–10000, shares 0–1000, limits) stay `number`.

### 4.2 Types and determinism
`types.ts`: `type Minor = bigint`. `Share = {userId, paidMinor, owedMinor}`. `Debt = {fromUserId, toUserId, currencyCode, amountMinor}`. `Money = {currencyCode, amountMinor}`. `SplitInput` = discriminated union mirroring §5 `Split` **output** types (`equal{userIds}`, `exact{entries:{userId, amountMinor: bigint}}`, `percent{entries:{userId, basisPoints}}`, `shares{entries:{userId, shares}}`, `adjustment{entries:{userId, adjustmentMinor: bigint}}`). `ExpenseCalcInput = {amountMinor, payers:{userId, amountMinor}[], split: SplitInput}`.
`errors.ts`: `SplitError extends Error {code}` with codes `NO_PAYERS | NO_PARTICIPANTS | DUPLICATE_USER | NEGATIVE_AMOUNT | PAYERS_SUM_MISMATCH | EXACT_SUM_MISMATCH | PERCENT_NOT_100 | ZERO_SHARES | ADJUSTMENT_EXCEEDS_TOTAL | AMOUNT_OUT_OF_RANGE`.
Determinism rule (everywhere): when remainder units or ties must be broken, order users by `userId` ascending (string compare). Same input set ⇒ same output, regardless of input order.

### 4.3 Files
| File | Exports | Test cases (each a `test()` in the co-located file) |
|---|---|---|
| `currencies.ts` | `CURRENCIES: {code,symbol,decimals}[]` (30: USD EUR GBP INR JPY CAD AUD CHF CNY SGD AED HKD NZD SEK NOK DKK MXN BRL ZAR KRW THB IDR MYR PHP PLN TRY KWD BHD SAR ILS), `getCurrency(code)`, `isCurrency(code)` | unknown code throws / false; JPY decimals 0; KWD decimals 3; codes unique |
| `categories.ts` | `CATEGORIES: {id, label, group}[]` (two-level flattened, `general` default), `isCategory(id)` | `general` exists; ids unique |
| `money.ts` | `parseMoney(input: string, code): Minor` · `formatMoney(minor: bigint\|string, code, {signed?}): string` · `toDecimalString(minor, code)` · `toMinor(s: string): bigint` (strict `^-?\d+$`) | "12.34" USD→1234n; "12"→1200n; "12.3"→1230n; "0.005" USD throws; "1,000" throws; "-1" throws; "1e3" throws; "" throws; JPY "500"→500n, "5.5" JPY throws; KWD "1.234"→1234n; format 123456n USD→"$1,234.56"; format "123456" same; 0n→"$0.00"; -500n→"-$5.00"; JPY 1500n→"¥1,500"; > 1e11 throws AMOUNT_OUT_OF_RANGE; toMinor("1.5") throws; implemented with string/bigint ops only (no `/100`) |
| `allocate.ts` | `allocate(total: Minor, weights: {userId, weight: number (int ≥0)}[]): Map<userId, Minor>` — largest-remainder on bigint: `base_i = total*w_i / W` (floor), leftover units go one each to the largest remainder `total*w_i mod W`, ties → lowest userId | [1,1,1] of 100n → 34/33/33; [1,1,1] of 2n → 1/1/0 by id; zero weight gets 0n; all-zero throws ZERO_SHARES; reordered input ⇒ identical map; Σ = total always (property test); total 1e11 with weights up to 10000 exact |
| `splits.ts` | `computeShares(input: ExpenseCalcInput): Share[]`. Helpers `splitEqual`, `splitExact`, `splitPercent`, `splitShares`, `splitAdjustment` each `(total, entries) → Map<userId, owed>`; `paymentShares(from, to, amount)` | **equal**: 1000n/3 → 334,333,333 (lowest ids get the extra); 1n/3 → 1,0,0 and users with owed 0 and paid 0 are dropped; single participant owes all. **exact**: sum ≠ total → EXACT_SUM_MISMATCH; zero allowed for a listed user. **percent** (basis points, 10000 = 100%): owed = `allocate(total, bp)` so Σ = total exactly; [3333,3333,3334] of 100n → 33/33/34 sum 100; Σbp ≠ 10000 → PERCENT_NOT_100. **shares**: [2,1] of 300n → 200/100; [2,1] of 100n → 67/33. **adjustment**: `rest = total − Σadj`; rest < 0 → ADJUSTMENT_EXCEEDS_TOTAL; owed_i = equal share of rest + adj_i; total 1000, {A:+100}, 3 people → A 400, B 300, C 300; any owed_i < 0 → NEGATIVE_AMOUNT. **payers**: multiple payers summing to total OK; mismatch → PAYERS_SUM_MISMATCH; none with amount > 0 → NO_PAYERS; no participant with owed > 0 → NO_PARTICIPANTS; duplicate userId in payers or entries → DUPLICATE_USER; amount ≤ 0 or > 1e11 → AMOUNT_OUT_OF_RANGE. **merge**: payer not a participant gets `{paid, owed:0n}`; payer+participant merged; output sorted by userId; Σpaid = Σowed = amount (property test over 200 random inputs, seeded PRNG, all five split types). **payment**: `paymentShares(from,to,a)` → `[{from, paid a, owed 0}, {to, paid 0, owed a}]` |
| `debts.ts` | `netOf(shares): Map<userId, Minor>` (paid − owed, zeros dropped) · `expenseDebts(shares, currencyCode): Debt[]` = `settle(netOf(shares))` · `simplifyDebts(nets, currencyCode): Debt[]` = `settle(nets)` where `settle` is greedy min-cash-flow: repeatedly match largest debtor with largest creditor (ties → lowest userId), transfer `min`, drop zeros · `pairwiseDebts(debts: Debt[]): Debt[]` (sum per ordered pair, then collapse A→B vs B→A per currency into one positive debt) | single payer 3-way equal → two debts to payer; multi-payer A paid 60, B 40, owed 50/50 → one debt B→A 10; nets {A:+50,B:-30,C:-20} → 2 debts; cyclic A→B→C→A equal → zero debts; count ≤ n−1; **invariant property test: for random nets summing to 0, recomputing nets from `simplifyDebts` output equals input exactly, and every amount > 0**; nets not summing to 0 throws; pairwise A→B 10 + B→A 4 → A→B 6; different currencies never combined |
| `balances.ts` | `netByCurrency(expenses: {currencyCode, shares}[]): Map<code, Map<userId, Minor>>` · `friendBalances(expenses, meId): Map<friendId, Money[]>` (Σ over each expense of `pairwiseDebts(expenseDebts(...))` touching me, per currency; + = they owe me) · `groupBalances(expenses, memberIds, simplify): {memberBalances, originalDebts, simplifiedDebts}` where `originalDebts = pairwiseDebts(all expenseDebts)` and `simplifiedDebts = simplify ? simplifyDebts(net) per currency : originalDebts` · `totals(friendBalances): {currencyCode, owedToMeMinor, iOweMinor, netMinor}[]` | empty → empty; USD and EUR kept separate (never summed); payment cancels an equal debt to zero and zero balances are omitted; friend view across two groups + non-group sums correctly; group nets sum to 0n per currency; for every member, net from `originalDebts` = net from `simplifiedDebts` = `netByCurrency` (property test); simplify=false → simplifiedDebts equals originalDebts |

`index.ts` re-exports all. Core has no runtime or type imports from other workspaces.
Known semantics: a friend balance is derived per expense from `expenseDebts` (greedy), so for multi-payer expenses the attribution of who-owes-whom-inside-the-expense follows the greedy match. Group nets are exact regardless.

---

## 5. REST API contract

Base `/api`. All bodies JSON except receipt upload (multipart). Auth: `Authorization: Bearer <token>` (mobile) **or** cookie `sw_session` (web); if both are present the Bearer wins. `auth: yes` routes return 401 without either.
Every route file is a one-liner: `export const POST = route({ auth: true, body: ExpenseInput }, expenses.create)`. `route()` (`server/http/route.ts`) does, in order: origin check (§9) → rate limit (when configured) → resolve user → parse JSON/query with zod → call handler → serialize with the bigint replacer → map errors. Route handlers use the default Node runtime; no `runtime = 'edge'` anywhere.

Error body: `{ "error": { "code": string, "message": string, "details"?: unknown } }`.

| HTTP | code | when |
|---|---|---|
| 400 | `VALIDATION_ERROR` | zod failure (`details` = flattened issues); bad cursor |
| 400 | `INVALID_RESET_TOKEN` | reset token unknown, used, superseded or expired |
| 401 | `UNAUTHENTICATED` / `INVALID_CREDENTIALS` | no/expired/unknown token; bad login |
| 403 | `CSRF_REJECTED` | origin check failed (§9) |
| 404 | `NOT_FOUND` | missing **or not visible to you** (never 403 for membership — avoids leaking existence) |
| 409 | `EMAIL_TAKEN`, `BALANCE_NOT_ZERO`, `BALANCES_NOT_SETTLED`, `ALREADY_MEMBER`, `ALREADY_FRIENDS` | conflicts |
| 413 | `PAYLOAD_TOO_LARGE` | receipt > 5 MB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | body not JSON on JSON routes; receipt not jpeg/png/webp by magic bytes |
| 422 | `SPLIT_INVALID` (`details.reason` = SplitError code), `NOT_PARTICIPANT_ELIGIBLE` | semantic split errors; participant not a member/friend |
| 429 | `RATE_LIMITED` (+ `Retry-After` header) | auth/upload limits |
| 500 | `INTERNAL` | anything else (logged server-side with request id, generic message) |

Pagination (expenses, activity): query `?limit=20&cursor=<opaque>` (limit 1–50, default 20). Response `Page<T> = { items: T[], nextCursor: string | null }`. Cursor = base64url of `"<sortKey>|<id>"`; keyset on (`date DESC, id DESC`) for expenses and (`created_at DESC, id DESC`) for activity. Bad cursor → 400.

### Shared schemas (`@repo/validator`)
```ts
// common.ts
Uuid = z.uuid(); CurrencyCode = z.string().refine(isCurrency);   // from @repo/core
MinorString = z.string().regex(/^(0|[1-9]\d{0,11})$/).transform(BigInt);                 // ≥ 0
AmountMinor = MinorString.refine(v => v > 0n && v <= 100_000_000_000n);                  // > 0, ≤ 1e11
SignedMinorString = z.string().regex(/^-?(0|[1-9]\d{0,11})$/).transform(BigInt);
IsoDate = z.iso.date(); PageQuery = z.object({limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().max(200).optional()});
Email = z.email().max(254).transform(s => s.toLowerCase()); Name = z.string().trim().min(1).max(100);
// auth.ts
Signup = z.object({ name: Name, email: Email, password: z.string().min(8).max(128), client: z.enum(['web','mobile']).default('web') });
Login  = z.object({ email: Email, password: z.string().min(1).max(128), client: z.enum(['web','mobile']).default('web') });
UpdateMe = z.object({ name: Name.optional(), defaultCurrency: CurrencyCode.optional() });
ForgotPassword = z.object({ email: Email }); ResetPassword = z.object({ token: z.string().min(1).max(200), password: /* same as Signup */ });
// friends.ts
AddFriend = z.object({ email: Email, name: Name.optional() });   // unknown email → invited placeholder (name required then, else 400)
// groups.ts
GroupType = z.enum(['home','trip','couple','other']);
CreateGroup = z.object({ name: Name, type: GroupType.default('other'), defaultCurrency: CurrencyCode.optional(), memberIds: z.array(Uuid).max(50).default([]) });
UpdateGroup = z.object({ name: Name.optional(), type: GroupType.optional(), simplifyDebts: z.boolean().optional(), defaultCurrency: CurrencyCode.optional() });
AddMember = z.union([ z.object({ userId: Uuid }), z.object({ email: Email, name: Name.optional() }) ]);
// expenses.ts
Payer = z.object({ userId: Uuid, amountMinor: MinorString });
Split = z.discriminatedUnion('type', [
  z.object({ type: z.literal('equal'),      userIds: z.array(Uuid).min(1).max(50) }),
  z.object({ type: z.literal('exact'),      entries: z.array(z.object({ userId: Uuid, amountMinor: MinorString })).min(1).max(50) }),
  z.object({ type: z.literal('percent'),    entries: z.array(z.object({ userId: Uuid, basisPoints: z.number().int().min(0).max(10000) })).min(1).max(50) }),
  z.object({ type: z.literal('shares'),     entries: z.array(z.object({ userId: Uuid, shares: z.number().int().min(0).max(1000) })).min(1).max(50) }),
  z.object({ type: z.literal('adjustment'), entries: z.array(z.object({ userId: Uuid, adjustmentMinor: SignedMinorString })).min(1).max(50) }),
]);
ExpenseInput = z.object({ groupId: Uuid.nullable(), description: z.string().trim().min(1).max(140), details: z.string().max(2000).optional(),
  category: z.string().refine(isCategory).default('general'), currencyCode: CurrencyCode, amountMinor: AmountMinor, date: IsoDate,
  payers: z.array(Payer).min(1).max(50), split: Split });
ExpenseListQuery = PageQuery.extend({ groupId: Uuid.optional(), friendId: Uuid.optional() });   // neither = all mine
PaymentInput = z.object({ groupId: Uuid.nullable(), fromUserId: Uuid, toUserId: Uuid, amountMinor: AmountMinor,
  currencyCode: CurrencyCode, date: IsoDate, details: z.string().max(2000).optional() }).refine(p => p.fromUserId !== p.toUserId);
// comments.ts
CreateComment = z.object({ content: z.string().trim().min(1).max(1000) });
```
`expenses.test.ts` includes a compile-time check that `z.output<typeof Split>` is assignable to core's `SplitInput` (and vice versa), so the two definitions can't drift. Validator tests: `"012"`, `"1.5"`, `"-1"`, `1234` (number) and `"100000000001"` rejected as `amountMinor`.

### Response types (`@repo/validator/responses`, plain TS; every `*Minor` field is a `string`)
```ts
User = { id; email; name; status: 'active'|'invited'; defaultCurrency }       PublicUser = { id; name; email; status }
Money = { currencyCode; amountMinor: string }          // signed: + = owed to me
Debt  = { fromUserId; toUserId; currencyCode; amountMinor: string }
Friend = { user: PublicUser; balances: Money[] }
FriendDetail = Friend & { groups: { groupId: string|null; groupName: string|null; balances: Money[] }[] }
Group = { id; name; type; simplifyDebts; defaultCurrency; members: PublicUser[]; myBalances: Money[]; deletedAt: string|null }
GroupDetail = Group & { memberBalances: { userId; balances: Money[] }[]; originalDebts: Debt[]; simplifiedDebts: Debt[] }
Expense = { id; groupId; description; details; category; amountMinor: string; currencyCode; date; isPayment; splitType;
  splitInput: { payers; split } | null; shares: { userId; paidMinor: string; owedMinor: string }[]; users: PublicUser[];
  receipt: { id; url } | null; commentsCount; myNetMinor: string; createdBy; updatedBy; createdAt; updatedAt; deletedAt; deletedBy }
Comment = { id; expenseId; kind: 'user'|'system'; content; user: PublicUser|null; createdAt }
Activity = { id; type; actor: PublicUser; groupId; expenseId; payload; myEffect: Money|null; createdAt }
Balances = { totals: { currencyCode; owedToMeMinor: string; iOweMinor: string; netMinor: string }[]; friends: Friend[];
  groups: { groupId; name; balances: Money[] }[] }
Page<T> = { items: T[]; nextCursor: string|null }
```

### Endpoints
| Method & path | Auth | Body / query | 2xx response | Notes / errors |
|---|---|---|---|---|
| POST `/auth/signup` | no | `Signup` | 201 `{user, token?}` | web: sets cookie, no token; mobile: token in body. 409 EMAIL_TAKEN (active). 429 |
| POST `/auth/login` | no | `Login` | 200 `{user, token?}` | 401 INVALID_CREDENTIALS (same message + timing for unknown email, invited user, wrong password). 429 |
| POST `/auth/logout` | yes | — | 204 | deletes the session row, clears cookie |
| POST `/auth/forgot-password` | no | `ForgotPassword` | 204 | always 204 (unknown/invited emails: nothing sent). Active user: deletes their earlier tokens, stores a new 1-hour token, emails `${APP_ORIGIN}/reset-password?token=…` after responding. 429 (5/hour per client, 3/hour per email) |
| POST `/auth/reset-password` | no | `ResetPassword` | 204 | one tx: consume token, set password, delete **all** the user's sessions; then clears the email's login lockouts. No auto-login. 400 INVALID_RESET_TOKEN / VALIDATION_ERROR. 429 (10/hour per client) |
| GET `/me` · PATCH `/me` | yes | `UpdateMe` | 200 `User` | |
| DELETE `/me` | yes | `DeleteAccount` `{password}` | 204, clears `sw_session` | account deletion (Google Play). Re-auth: wrong password → 401 INVALID_CREDENTIALS, counted in the (email, client) lockout only (locked → 429); 409 BALANCES_NOT_SETTLED unless every balance is zero (per group, and per person outside groups, every currency); 10/hour per user. One tx: leave every non-deleted group (`removeMemberIn`, logs `member_removed`), delete friendships/sessions/password_resets and rate-limit rows keyed by the email, replace the name in `friend_added` activity payloads (the only activity snapshotting a name), anonymize the row (`status 'deleted'`, name "Deleted user", email `deleted+<id>@invalid`, no password). Expenses, shares, comments, receipts, activity stay. The old email is free: signup makes a fresh account; `findOrInvite` on a deleted row → 422 |
| GET `/friends` | yes | — | 200 `Friend[]` | sorted by name |
| POST `/friends` | yes | `AddFriend` | 201 `Friend` | creates invited user if unknown; 409 ALREADY_FRIENDS; adding self → 400 |
| GET `/friends/:userId` | yes | — | 200 `FriendDetail` | 404 if not a friend |
| DELETE `/friends/:userId` | yes | — | 204 | 409 BALANCE_NOT_ZERO |
| GET `/groups` | yes | — | 200 `Group[]` | my non-deleted groups |
| POST `/groups` | yes | `CreateGroup` | 201 `GroupDetail` | creator auto-added; memberIds must be my friends (else 422) |
| GET `/groups/:id` | member | — | 200 `GroupDetail` | deleted groups still readable by members |
| PATCH `/groups/:id` | member | `UpdateGroup` | 200 `GroupDetail` | activity `group_updated` |
| DELETE `/groups/:id` · POST `/groups/:id/restore` | member | — | 204 / 200 `GroupDetail` | soft delete |
| POST `/groups/:id/members` | member | `AddMember` | 201 `GroupDetail` | userId path: must be my friend (else 422); email path creates invited user + friendship with adder; 409 ALREADY_MEMBER |
| DELETE `/groups/:id/members/:userId` | member | — | 204 | self = leave; 409 BALANCE_NOT_ZERO; 404 on a deleted group (its expenses are outside the ledger) |
| GET `/expenses` | yes | `ExpenseListQuery` | 200 `Page<Expense>` | group: member else 404; friend: must be friends else 404, expenses where both have shares; includes deleted (flagged) |
| POST `/expenses` | yes | `ExpenseInput` | 201 `Expense` | see eligibility below; 422 SPLIT_INVALID |
| GET `/expenses/:id` | visible | — | 200 `Expense` | |
| PATCH `/expenses/:id` | writable | `ExpenseInput` (full replace) | 200 `Expense` | not for payments (400); eligibility re-checked against the **new** groupId/participants; writes system comment(s) for changed amount/description/date |
| DELETE `/expenses/:id` · POST `/expenses/:id/restore` | writable | — | 204 / 200 `Expense` | soft delete / undelete (works for payments); restore re-checks eligibility of the current participants (422) |
| POST `/payments` | yes | `PaymentInput` | 201 `Expense` | group: me + both parties members; no group: I'm from or to, and from/to are friends |
| GET `/expenses/:id/comments` · POST | visible / writable | `CreateComment` | 200 `Comment[]` / 201 `Comment` | oldest first, excludes deleted |
| DELETE `/comments/:id` | author | — | 204 | others' → 404 |
| POST `/expenses/:id/receipt` | writable | multipart field `file` | 201 `{id,url}` | replaces existing; 413/415; 429 |
| DELETE `/expenses/:id/receipt` | writable | — | 204 | |
| GET `/receipts/:id` | visible (via expense) | — | 200 image bytes | `Content-Type` from DB, `nosniff`, `Content-Disposition: inline`, `Cache-Control: private, max-age=3600` |
| GET `/balances` | yes | — | 200 `Balances` | per currency, no conversion |
| GET `/activity` | yes | `PageQuery` | 200 `Page<Activity>` | `visible_to @> ARRAY[$me]::uuid[]` |
| GET `/health` | no | — | 200 `{ok:true}` | `SELECT 1` |

Visibility & eligibility (enforced in services, tested in `security/authz.test.ts`):
- Expense **visible** to user U ⇔ U has an `expense_shares` row for it, OR it has `group_id` and U is a current member of that group.
- Expense **writable** by U ⇔ group expense: U is a current member of the group and the group is not deleted; non-group: U has a share. Else 404. (A removed member can still read, not change, old group expenses.)
- Group expense create/update: actor is a member; every payer/participant is a current member.
- Non-group expense create/update: actor must be a payer or participant; every other user must be the actor's friend. On save, missing friendships among all participants are created (same as the original Splitwise app).
- Activity `visible_to` = all users with shares in the expense ∪ current group members (group events: members; friend events: the pair).

Server flow for expense create: validate (zod) → eligibility → `computeShares` (core; SplitError → 422) → tx { insert expense, shares, activity(+`netByUser`) } → reload → `Expense`.

---

## 6. Web app (`apps/web`)

Routes (`src/app/**/page.tsx` renders `src/views/<Name>View.tsx`; views are client components using `@repo/api-client/react` hooks):

| Route | View | Contents |
|---|---|---|
| `/` | LandingView | marketing hero, CTA → /signup |
| `/login`, `/signup` | LoginView, SignupView | split screen: illustration left, form card right |
| `/dashboard` | DashboardView | balance hero (one line per currency) + stat tiles, Friends/Groups segmented list, Add expense + Settle up |
| `/groups` | GroupsView | group cards, filter chips All/Outstanding/Settled, New group dialog |
| `/groups/[id]` | GroupView | Expenses / Balances tabs; balances show simplified (or original) debts with "Settle" per row |
| `/groups/[id]/settings` | GroupSettingsView | name/type/currency, simplify toggle, members add/remove, leave, delete/restore |
| `/friends`, `/friends/[id]` | FriendsView, FriendView | list with balances, add friend; detail with per-group breakdown + shared expenses |
| `/expenses` | AllExpensesView | infinite list of all my expenses |
| `/activity` | ActivityView | infinite feed; deleted-expense entries have Restore |
| `/account` | AccountView | name, default currency, logout |

URL-addressable overlays (any app page): `?add=1[&groupId=|&friendId=]` → `AddExpenseModal`; `?expense=<id>` → `ExpenseDrawer` (detail, shares, receipt upload/view, comments, edit, delete); `?settle=1&groupId=|friendId=` → `SettleUpModal` (prefilled with suggested debt per currency, editable).

Key components: `AppShell` (sidebar ≥lg, icon rail md, bottom pill nav <md), `SplitEditor` (segmented control equal/exact/percent/shares/adjustment; live preview via `computeShares` from `@repo/core`; shows "left to assign" and disables Save on SplitError; percent typed as "33.33" → basis points by string parsing, not float math), `PayerPicker` (single or multiple payers), `AmountInput` (serif, currency pill, `parseMoney` → sends `String(minor)`), `MoneyText`/`BalanceBadge` (number + words, `formatMoney`), `ReceiptUploader` (`<input type="file" accept="image/jpeg,image/png,image/webp">`, client checks ≤5 MB). Tokens: CSS vars in `globals.css` (`:root` / `[data-theme=dark]`) copied from design-system.md; Tailwind 4 `@theme` maps to them. Fonts via `next/font/google` (Inter, Instrument Serif).

Data fetching: `src/lib/api.ts` creates `createApi({ baseUrl: '', credentials: 'include' })`; `providers.tsx` wraps `QueryClientProvider` + `ApiProvider`. Query keys centralised in `@repo/api-client/keys.ts`; mutations invalidate: expense/payment → `['expenses']`, `['balances']`, `['groups', id]`, `['friends']`, `['activity']`.
Auth flow: login form → `POST /api/auth/login` → httpOnly cookie → `router.replace(next ?? '/dashboard')` (`next` accepted only if it starts with `/` and not `//` — no open redirect). `src/proxy.ts` redirects `(app)` routes to `/login?next=` when the cookie is absent and `/login|/signup` to `/dashboard` when present (presence only; the API validates). A 401 from any query → client `onUnauthorized` → `/login`.
`next.config.ts`: `transpilePackages`, `headers()` (§9). Nothing else.

---

## 7. Mobile app (`apps/mobile`)

**Run path (no EAS account needed):** a local **dev build** via `bunx expo run:android` (prebuilds `android/`, compiles with Gradle, installs on the running emulator, starts Metro). Expo Go is not used: it only ships the newest SDK and `expo-dev-client` is installed. `android/` is git-ignored and regenerated. Gradle uses `JAVA_HOME` = Android Studio's bundled JBR (`/Applications/Android Studio.app/Contents/jbr/Contents/Home`); `ANDROID_HOME=~/Library/Android/sdk`; AVD `Medium_Phone_API_37.0`. Debug builds allow cleartext HTTP to `10.0.2.2`.

expo-router tree (`src/app`, routes are thin and render screens from `src/features/*`):
```
_layout.tsx                 # fonts, QueryClientProvider, ApiProvider, AuthProvider, Stack; auth gate
(auth)/_layout.tsx  login.tsx  signup.tsx
(tabs)/_layout.tsx          # floating pill tab bar: Home, Groups, [+ FAB], Activity, Account
(tabs)/index.tsx            # Home: balance hero, Friends|Groups segmented list
(tabs)/groups.tsx  (tabs)/add.tsx (FAB → router.push('/expenses/new'))  (tabs)/activity.tsx  (tabs)/account.tsx
groups/new.tsx  groups/[id]/index.tsx  groups/[id]/settings.tsx
friends/index.tsx  friends/add.tsx  friends/[id].tsx
expenses/new.tsx            # presentation: 'modal'; params groupId|friendId
expenses/[id]/index.tsx  expenses/[id]/edit.tsx
settle.tsx                  # presentation: 'modal'; params groupId|friendId
```
- API client: the same `@repo/api-client` (`createApi({ baseUrl: env.EXPO_PUBLIC_API_URL, getToken: tokenStore.get, onUnauthorized })`) and the same react-query hooks as web. Login/signup send `client: 'mobile'` and store `token`.
- `state/tokenStore.ts`: `expo-secure-store` key `sw.token`. Never AsyncStorage.
- `AuthProvider`: loads token at boot (splash held until resolved), exposes `signIn/signOut`; `onUnauthorized` clears token and `router.replace('/(auth)/login')`.
- `env.ts`: zod-validates `EXPO_PUBLIC_API_URL` (URL, default `http://10.0.2.2:3000`).
- Receipts: `expo-image-picker` → `FormData.append('file', {uri, name, type})`; display with `expo-image` `source={{ uri, headers: { Authorization } }}`.
- Styling: `StyleSheet` + `src/ui/theme.ts`, `useColorScheme()` for dark. Split editor reuses `computeShares` from core. Every interactive element and key text has a `testID` (RN maps it to the Android resource-id used by the adb smoke): `login-email`, `login-password`, `login-submit`, `home-balance`, `tab-groups`, `group-row-<name>`, `fab-add`, `expense-description`, `expense-amount`, `expense-save`, `expense-row-<description>`.
- `app.config.ts`: name "SplitGuys", slug `splitguys`, scheme `splitguys`, android.package / ios.bundleIdentifier `dev.splitguys.app`, `userInterfaceStyle: 'automatic'`, plugins `expo-router`, `expo-secure-store`, `expo-image-picker` (photos/camera permission strings), `expo-font`. Scripts: `dev` (`expo start --port 8190`), `android` (`expo run:android --port 8190`), `check-types`, `lint`, `test` (`bun test src`), `e2e:android` (`bun e2e/smoke.ts`), `doctor` (`expo-doctor`).

---

## 8. Testing strategy

| Layer | Tool | Where | What |
|---|---|---|---|
| core | bun test | `packages/core/src/*.test.ts` | every case in §4 + seeded property tests. 100% branch target |
| validator | bun test | `packages/validator/src/*.test.ts` | one accept + boundary rejects per schema (max lengths, money strings, bad uuid, unknown currency/category, emails lowercased) + Split↔SplitInput type check |
| api-client | bun test | `packages/api-client/src/client.test.ts` | inject fake `fetch`: Bearer header when token, `credentials` passthrough, JSON error → `ApiError{status,code}`, network failure → `NetworkError`, 401 calls `onUnauthorized`, money fields round-trip as strings |
| server services | bun test + real Postgres | `server/features/*/*Service.test.ts` | call service fns with the pool; assert DB state + returned shapes; authz cases per service |
| route handlers | bun test | `server/http/route.test.ts`, a few `features/*/handlers` tests | build `new Request(...)`, call exported `GET/POST`; status codes, cookie flags, CSRF, 401/404/415/429 mapping, bigint serialized as string |
| authz matrix | bun test | `server/security/authz.test.ts` | for every endpoint: unauthenticated → 401; stranger → 404; member/participant → 2xx |
| repo hygiene | script | `scripts/check-file-size.ts` | run first by `bun run test`; fails listing offending files |
| web components | bun test + `react-dom/server` `renderToStaticMarkup` | `src/components/*.test.tsx` | BalanceBadge words+sign, MoneyText formatting, SplitEditor preview totals |
| mobile logic | bun test | `apps/mobile/src/**/*.test.ts` | pure modules only (env, form→ExpenseInput mappers). No RN rendering, no `react-native` imports in tested modules |
| web E2E | Playwright (chromium, headless) | `apps/web/e2e/*.e2e.ts` (`testMatch: /.*\.e2e\.ts/`; `bun test` ignores them) | signup/login/logout; create group + add member by email; add expense with each split type; multi-payer; settle up zeroes balance; simplify toggle changes debt count; receipt upload + view; comment; delete + restore from activity; multi-currency balance shows two currencies; stranger URL → 404 page |
| Android smoke | `bun e2e/smoke.ts` (adb + `uiautomator dump`, resource-id = testID) | `apps/mobile/e2e/` | assumes emulator booted + dev build installed (`bun run android`), API on :3000 with seeded dev DB; logs in as alice, sees `home-balance`, opens Goa Trip, adds expense "Smoke taxi" 12.00, sees row. Screenshots on failure to `apps/mobile/e2e/artifacts/` (git-ignored). `adb.test.ts` unit-tests the uiautomator XML parsing only |

Test DB harness:
- `apps/web/bunfig.toml`: `[test] preload = ["./src/server/test/preload.ts"]`. Preload sets `process.env.DATABASE_URL = process.env.TEST_DATABASE_URL` (throws if missing — never run tests against the dev DB).
- `fixtures.ts`: `resetDb()` (migrate once per process, then `TRUNCATE` all tables except `schema_migrations` `CASCADE`), `resetRateLimits()`, `makeUser({name?, email?, password?})`, `makeGroup(owner, members)`, `makeExpense(...)`, `authed(user)` → `{cookie, bearer}`. Server tests call `resetDb()` in `beforeEach`. bun runs test files sequentially in one process, so no cross-file DB races; only apps/web touches Postgres.
- E2E `playwright.config.ts`: loads `apps/web/.env` via `process.loadEnvFile('.env')`; `webServer.command = 'bun run build && bunx next start --port 3100'` with `env: { DATABASE_URL: E2E_DATABASE_URL, APP_ORIGIN: 'http://localhost:3100', RECEIPTS_DIR: './.data/receipts-e2e' }` (a production build on its own port, so it never collides with a running `next dev`); `globalSetup` runs migrate + seed against the E2E DB and saves a logged-in `storageState` per seed user (tests reuse it, so rate limits are never hit); `workers: 1`, `retries: 0`.

Seed (`apps/web/src/server/db/seed.ts`, `bun run db:seed`; also called by E2E global-setup and used by the Android smoke against the dev DB). It **truncates first** (idempotent) and refuses to run when `NODE_ENV=production`. Shares are computed with `computeShares` from core, so seed data obeys the balance trigger. Password for all: **`Password123!`**
- `alice@example.com` (Alice, INR default), `bob@example.com`, `carol@example.com`, `dave@example.com` (USD); invited placeholder `erin@example.com`. Friendships: alice–bob, alice–carol, bob–carol, alice–dave, alice–erin.
- Group "Goa Trip" (trip, INR, simplify on): alice, bob, carol, erin. Expenses: "Hotel" ₹9,000.00 alice paid, equal (alice, bob, carol); "Scuba" ₹6,000.00 bob 4,000 + carol 2,000 paid, shares alice 2 : bob 1 : carol 1 : erin 1; "Dinner" $90.00 USD alice paid, percent alice 50 / bob 25 / carol 25.
- Group "Flat 4B" (home, USD): alice, dave. "Rent" $1,200.00 dave paid, exact 600/600; payment alice→dave $300.00.
- Non-group: alice & bob "Movie" $30.00, bob paid, equal. One comment on "Hotel". Receipt `db/fixtures/receipt.jpg` (tiny valid JPEG) attached to "Hotel".
- Expected group nets (pinned by a seed test; E2E asserts the same numbers). Goa Trip INR: alice +360000, bob −20000, carol −220000, erin −120000 (Σ 0). Goa Trip USD: alice +4500, bob −2250, carol −2250. Flat 4B USD: alice −30000, dave +30000. Non-group USD: alice −1500 to bob.

TDD workflow (every agent, every unit):
1. **Red** — write the test(s) from this spec; run them; confirm they fail for the right reason (assertion or missing export, not a typo/config error). Paste the failing summary line in your phase report.
2. **Green** — minimum code to pass; run the workspace's `bun test` + `check-types`.
3. **Refactor** — only with tests green; split any file approaching 200 lines.
Never edit a test to make it pass unless the spec says the test was wrong (then say so in the report).

Working tree & git: **one working tree, no worktrees, no agent branches.** Agents never run `git` write commands (`add`, `commit`, `stash`, `checkout`, `reset`) — a shared index would interleave their work. The orchestrator commits at each phase gate (`git init` happens in phase 1a). Isolation comes from strict directory ownership (§10).

---

## 9. Security requirements

- **Passwords**: `node:crypto` `scrypt` (N=2^16, r=8, p=2, maxmem 256 MiB, 16-byte random salt, 32-byte key), stored as `scrypt$16$8$2$<salt b64>$<hash b64>`; compare with `timingSafeEqual`. Login always runs one scrypt: unknown email / invited user verifies against a precomputed `DUMMY_HASH` (no timing oracle). Min length 8, max 128.
- **Sessions**: opaque token = 32 bytes `randomBytes` base64url; DB stores only `sha256(token)` in `sessions` with `expires_at = now() + 30 days`. `requireUser` = one query: `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() AND u.status = 'active'`. Logout deletes the row. Same token is the web cookie value and the mobile Bearer. No JWT, no refresh tokens (30-day expiry, re-login after). `// ponytail: expired rows are deleted lazily on login; add a cron if the table grows`.
- **Cookie**: `sw_session`; `HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`; `Secure` when `APP_ORIGIN` starts with `https://`.
- **CSRF / origin check** (`security/origin.ts`, applied by `route()` to every non-GET/HEAD request): if the request has an `Authorization: Bearer` header → skip (no ambient credential). Otherwise, if an `Origin` header is present it must equal `APP_ORIGIN`; if absent, reject when a `sw_session` cookie is present. Covers login CSRF too (signup/login from a foreign origin → 403) while letting mobile login (no Origin, no cookie) through. GET handlers never mutate. JSON routes require `Content-Type: application/json` (415).
- **Authz**: every service function takes `actorId` and checks visibility/membership in the same SQL as the read (e.g. `JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = $actor`). Non-visible → 404. Covered by `authz.test.ts` for every endpoint in §5, including IDOR cases: another user's expense/receipt/comment/group id, moving an expense into a group I'm not in, adding a non-friend as participant or group member.
- **Rate limits** (`security/rateLimit.ts`, fixed window in Postgres `rate_limits` so every serverless instance shares it: one atomic `INSERT … ON CONFLICT DO UPDATE … RETURNING count`; expired rows swept at most once a minute per instance; failed-login counters are rows `login-fail:<email>|<client>` and `login-fail:<email>`): client key = **rightmost** `x-forwarded-for` entry (the one our proxy appended; earlier entries are client-controlled) **only when `TRUST_PROXY=true`**, else `"local"` (one shared bucket: fine for dev/test; logs a one-time warning when `NODE_ENV=production`). Login 10/min per key; failed logins: 5/15 min per (email, client key) so an attacker can't lock a victim out from elsewhere, plus a looser 50/hour per email from any clients to cap distributed guessing. Each attempt is **reserved atomically before scrypt** (so parallel requests can't overshoot) and given back on success; only INVALID_CREDENTIALS keeps it. Trade-off: anyone can lock an email's *logins* for up to an hour via the email-wide cap; a password reset clears every lockout for that email, and `DELETE /me` (already signed in) checks only the (email, client) key; signup 10/hour per key; `POST /friends` and `POST /groups/:id/members` 60/hour per user (limits email probing); receipt upload 30/hour per user; forgot-password 5/hour per key + 3/hour per (email, client) + 10/hour per email (one attacker can't burn a victim's quota); reset-password 10/hour per key. On Vercel set `TRUST_PROXY=true` (its edge overwrites `x-forwarded-for` with the client IP).
- **Login vs. password reset**: the session INSERT is conditional on the user still being active with the exact password hash that was verified (0 rows → 401), so a login that verified the old password just before a reset gets no session. Reset tokens are consumed only while the user is active.
- **User enumeration**: login is uniform (above). Forgot-password always returns 204 and sends mail in `after()` from `next/server` once the response is out (Resend latency can't leak; Vercel keeps the function alive for it); known emails still cost one extra INSERT/DELETE before the 204 (`ponytail:` — queue it if that ever matters). Signup's 409 EMAIL_TAKEN and add-friend's `status` reveal whether an email is registered — accepted for MVP (the original Splitwise app does the same), mitigated by the rate limits.
- **Uploads**: reject before parsing if `Content-Length` is missing or > 5 MB + 64 KB (413), so `request.formData()` never buffers an unbounded body; then re-check `file.size ≤ 5 MB`. Detect type from magic bytes (`sniffImage.ts`: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF....WEBP`), ignore client-declared type/filename (415 otherwise). Storage key = `${randomUUID()}.${ext}`: under `RECEIPTS_DIR` on disk (resolved absolute, `mkdir -p` on first write), or Vercel Blob pathname `receipts/<key>` with `access: "private"` when `BLOB_READ_WRITE_TOKEN` is set (the blob URL never reaches clients; the route streams `get()`'s body); never derive paths from input. Served only through the auth-checked route with stored `Content-Type` and `X-Content-Type-Options: nosniff`.
- **SQL**: only parameterized `pool.query(text, values)`; no string-built SQL with user data. Dynamic `ORDER BY`/columns come from whitelisted constants.
- **Input**: every route body/query validated by zod before the service; services trust types, never client-supplied ids for authz.
- **Errors**: 500 responses never include stack/SQL; log with request id.
- **Headers** (`next.config.ts` `headers()`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`. `// ponytail: no CSP yet; add nonce-based CSP before public deploy`.
- **Password reset / mail** (`server/mail/mail.ts`, `sendMail({to, subject, text, html})`): Resend (`POST https://api.resend.com/emails`) when `RESEND_API_KEY` + `MAIL_FROM` are set, never under `NODE_ENV=test` unless a test injects `fetch`. Outside production every message is also written to `${MAIL_OUTBOX_DIR:-./.data/outbox}/<ms>-<uuid>.json` (dev + e2e read links there; the e2e prod build must set `MAIL_OUTBOX_DIR` explicitly); the console line names recipient/subject/file only, never the body. Production with no transport: warn once, drop. Reset tokens: 32 random bytes base64url, sha256 stored, 1 hour, single use, a new request deletes earlier tokens.
- **Secrets**: `DATABASE_URL`, plus `RESEND_API_KEY` for real email. `.env*` git-ignored except `.env.example`; `envDrift.test.ts` fails if apps/web reads an env var missing from `apps/web/.env.example`. Mobile only reads `EXPO_PUBLIC_*`.
- **Data exposure**: `PublicUser.email` is only returned for users who share a friendship/group with the actor (true by construction of the queries; asserted in authz tests). Never return `password_hash` or session hashes.

---

## 10. Work breakdown & file ownership

Agents: **backend (BE)**, **web (WEB)**, **mobile (MOB)**, **test (TST)**, **security (SEC)**. One shared working tree. An agent may only create/edit files inside its owned paths for the current phase; reading anything is fine. Need a change elsewhere (including a new dependency) → report it to the orchestrator, who routes it to the owner. Owned paths below are disjoint within each phase.

### Phase 1a — scaffold (BE alone, blocks everything)
Owns: everything outside `docs/` that phase 1b/2 don't list — repo root files (`package.json`, `bun.lock`, `bunfig.toml`, `turbo.json`, `tsconfig.base.json`, `.gitignore`, `docker-compose.yml`, `docker/`, `scripts/`, `README.md`), every workspace's `package.json` + `tsconfig.json` (+ `apps/web/bunfig.toml`), `apps/web/{next.config.ts,postcss.config.mjs,.env.example}`, `apps/mobile/{app.config.ts,eslint.config.js}`, stub `src/index.ts` per package.
Does:
1. Writes every `package.json` with **all** dependencies and scripts from §2/§6/§7 for **every** workspace (apps/web scripts: `dev` `next dev --port 3000`, `build`, `start`, `test` `bun test src`, `check-types` `tsc --noEmit`, `db:migrate` `bun src/server/db/migrate.ts`, `db:seed` `bun src/server/db/seed.ts`, `e2e` `playwright test`).
2. `bun install`; in apps/mobile `bunx expo install --check` (fix to SDK-58 versions) and `bunx expo install @expo-google-fonts/inter @expo-google-fonts/instrument-serif`; `bunx playwright install chromium` in apps/web.
3. `scripts/check-file-size.ts` (+ a self-test: a 301-line fixture string fails, 300 passes); README (§12); `.gitignore` (`node_modules .next .env* !.env.example .data apps/mobile/android apps/mobile/ios apps/mobile/e2e/artifacts .turbo`).
4. `git init`, orchestrator makes the first commit.
Gate: `bun install --frozen-lockfile`, `bun run check-types` (stubs), `bun run db:up`, `bun run check-size`, `bunx expo-doctor` (apps/mobile) all pass. **From here on `package.json`/`bun.lock`/`bunfig.toml` are frozen for agents.**

### Phase 1b — contract + foundations (parallel)
| Agent | Owns | Delivers |
|---|---|---|
| TST | `packages/core/**` | all of §4, tests first. Delivers `types.ts` + `currencies.ts` + `categories.ts` **first** (validator imports them) |
| BE | `packages/validator/**`, `apps/web/src/server/{env.ts,env.test.ts,db/**,http/**,test/**,storage.ts}` | all schemas + `responses.ts` (lands first; api-client depends on it), migration 0001, migrate, pg client, `route()` + json/errors/cookies/auth/pagination, preload, fixtures, envDrift |
| SEC | `apps/web/src/server/security/**` (except `authz.test.ts`, written in phase 2) | `hashPassword(pw)`, `verifyPassword(stored, pw)`, `DUMMY_HASH`, `newSessionToken() → {token, hash}`, `hashToken(token)`, `rateLimit(key, {limit, windowMs}) → {ok, retryAfterSec}`, `resetRateLimits()`, `checkOrigin(req, appOrigin) → boolean`, `sniffImageMime(bytes) → mime \| null` — all with tests |
| WEB | `packages/api-client/**` (starts on `client.ts`/`errors.ts`; endpoints/hooks after `responses.ts` lands) | api client, endpoints, keys, hooks, tests |
| MOB | `apps/mobile/src/**` | app shell, AuthProvider, tokenStore, env, theme, ui primitives, tab layout with placeholder screens |
**Gate = contract freeze.** `bun test` + `check-types` green for core, validator, api-client, security, http; orchestrator reviews validator + responses + api-client against §5 and commits. After this gate `packages/**` is **frozen**: any contract change is an orchestrator spec edit, then the owner (BE for validator, WEB for api-client, TST for core) applies it while the other agents wait on that file.

### Phase 2 — features (parallel)
| Agent | Owns | Delivers |
|---|---|---|
| BE | `apps/web/src/app/api/**`, `apps/web/src/server/{features,db,http,test}/**`, `apps/web/src/server/storage.ts` | every endpoint in §5, service tests first, seed + seed test |
| WEB | `apps/web/src/{app/**` except `app/api/**`, `views,components,lib}/**`, `apps/web/src/proxy.ts` | all routes/overlays in §6; component tests; develops against the frozen contract (mock fetch in tests, real server as BE lands) |
| MOB | `apps/mobile/src/**` | all screens in §7, logic tests |
| TST | `apps/web/e2e/**`, `apps/web/playwright.config.ts`, `apps/mobile/e2e/**` | E2E specs against the spec (red until BE+WEB land), adb smoke script |
| SEC | `apps/web/src/server/security/**` | `authz.test.ts` matrix (red until BE lands); reviews BE code read-only and reports findings to the orchestrator |
Gate: each agent green on its own tests + `check-types`; whole repo `bun run test` green; orchestrator commits.

### Phase 3 — integration (parallel, read-mostly)
- TST: run Playwright + Android smoke; file failures as a list (test, expected, actual, owning dir). Owns only e2e dirs.
- SEC: audit against §9 (authz, cookies, CSRF, uploads, rate limits, SQL, secrets, error leakage); write a failing test for each finding in `server/security/audit/*.test.ts` (SEC-owned). No fixes outside owned dirs.

### Phase 4 — fixes
Each failure/finding is routed to the owner of the file that must change (phase-2 ownership). Owner keeps the failing test, fixes, re-runs DoD. Loop 3→4 until DoD passes.

Dependency graph: 1a → 1b (core types → validator → responses → api-client; contract freeze) → 2 (BE/WEB/MOB/TST/SEC parallel) → 3 → 4.

---

## 11. Definition of done (run from repo root)

```bash
bun install --frozen-lockfile
cp -n apps/web/.env.example apps/web/.env
bun run db:up                                     # postgres:16-alpine healthy
bun run check-types                               # all workspaces
bun run test                                      # check-size, then core, validator, api-client, web (real-DB), mobile
bun run e2e                                       # Playwright headless, all *.e2e.ts green
bun run db:migrate && bun run db:seed && bun run --cwd apps/web dev &   # API on :3000 for the device
bun run android && bun run e2e:android            # emulator Medium_Phone_API_37.0, smoke green
(cd apps/mobile && bunx expo-doctor)              # no errors
```
Plus: every §5 endpoint has a service test and an authz row; every §4 function has its listed cases; no `TODO` without a `ponytail:` reason; `apps/web/.env.example` matches code.

---

## 12. Root README (written in phase 1a, kept current by the orchestrator)
Sections, each a copy-pasteable block: **Prerequisites** (bun 1.3.9, Node 24, Docker, Android Studio + SDK + AVD, `JAVA_HOME` to Studio JBR, `ANDROID_HOME`) · **Setup** (`bun install`, `cp apps/web/.env.example apps/web/.env`, `bun run db:up`, `bun run db:migrate`, `bun run db:seed`) · **Run** (`bun run dev` → web+API on http://localhost:3000, Metro on 8190; first time `bun run android` to build/install the dev build) · **Demo logins** (seed users, `Password123!`) · **Test** (`bun run test`, `bun run e2e`, `bun run e2e:android`) · **Reset DB** (`bun run db:down -- -v && bun run db:up`) · **Layout** (one paragraph pointing to `docs/spec.md`).

---

## Review log
- Money on the wire is now decimal strings; code uses `bigint` end to end (§4.1 table: pg string → BigInt → JSON replacer → string); core `Minor` is `bigint`.
- Validator money fields use `MinorString`/`AmountMinor`/`SignedMinorString` (regex + transform to bigint); added rejection cases.
- Percent split defined as `allocate(total, basisPoints)` so Σ = total exactly; adjustment math and its errors made explicit.
- `allocate` algorithm spelled out in bigint (floor + largest remainder, ties by userId); added Σ=total property test.
- `debts.ts`: defined `netOf`/`settle`; `expenseDebts` and `simplifyDebts` share one greedy; added property test that simplification preserves every net exactly; renamed `netPairwise` → `pairwiseDebts` with defined semantics.
- `balances.ts`: defined original vs simplified debts and a property test that both preserve member nets; documented multi-payer friend-attribution semantics.
- Removed FX conversion (`fx.ts`, provider, `BalancesQuery`, `converted`): YAGNI; balances stay per currency.
- Removed `currencies` table, `/currencies` endpoint and migrate upsert; currencies/categories validated in zod from core constants.
- Broke the core↔validator type cycle: core owns `SplitInput`; validator depends on core; compile-time check keeps them in sync.
- Replaced JWT + sessions with opaque hashed session tokens in one table; dropped `jose`, `JWT_SECRET`, `revoked_at`, `sid` claims.
- Replaced `@node-rs/argon2` (native, needed `serverExternalPackages`) with `node:crypto` scrypt; same code under Node and bun test.
- Removed `@repo/tokens` package; tokens copied from design-system.md into `globals.css` and mobile `ui/theme.ts`.
- Dropped `date-fns`, `expo-haptics`; payment editing deferred (delete + re-record).
- Env moved to per-app files (`apps/web/.env.example`); mobile API URL defaults to `http://10.0.2.2:3000`; added `TRUST_PROXY`.
- turbo `envMode: loose` so tasks see DB env; root scripts for dev/test/e2e/db:*/android delegate with `bun run --cwd`.
- `bun run test` runs check-size first; check-size gains a self-test and covers `.css`.
- Mobile run path fixed to a local dev build via `bunx expo run:android` (no EAS, no Expo Go); JAVA_HOME/ANDROID_HOME/AVD documented.
- pg pool cached on `globalThis`; explicit "no int8 type parser" rule; route handlers stay on Node runtime.
- Activity query uses `visible_to @> ARRAY[$me]` so the GIN index is actually used.
- CSRF rule rewritten: Bearer skips; foreign Origin rejected always (covers login CSRF); missing Origin rejected only with a cookie.
- Cookie `Secure` keyed on `https` APP_ORIGIN (works for local prod-build E2E).
- Rate-limit key ignores `x-forwarded-for` unless `TRUST_PROXY=true`; added limits on friend/member adds; documented accepted enumeration.
- Uploads: Content-Length checked before `formData()` buffering.
- Added IDOR cases (moving expense to foreign group, non-friend member add) and open-redirect guard on `?next=`.
- Documented invited-placeholder claim risk (no email verification) as a `ponytail:` item.
- E2E runs a production build on :3100 with its own DB/receipts dir and storageState logins (avoids dev-server clash and rate limits).
- Seed: idempotent truncate, prod guard, friendships listed, erin in a group, uses `computeShares`, seed test pins expected balances.
- Process: single working tree, no worktrees/branches, agents never run git writes; orchestrator commits at gates.
- Phase 1a installs every dependency (incl. Expo fonts, Playwright chromium) and freezes package.json/bun.lock; deps requested via orchestrator.
- Phase 1b ends in an explicit contract freeze (core types, validator, responses, api-client) before phase 2.
- Ownership made disjoint: SEC owns all of `server/security/**` (authz test moved there); BE no longer owns it; `storage.ts` assigned to BE.
- TDD: red run must be observed and reported (no per-step commits).
- Added §12 README spec and a full DoD using root scripts.
- Phase 1a (BE): `expo install --check` against expo-router 58.0.35 required `react-native 0.88.1 → 0.88.2` and `react-native-screens ~4.30.1 → ~4.31.0`; applied via `expo install --fix`, then regenerated `bun.lock` from scratch to drop a stale nested screens 4.30.1 that failed expo-doctor's duplicate-native-module check. Font package versions recorded. validator/api-client use wildcard subpath exports (`"./*": "./src/*.ts"`, plus `./react`) so new files need no package.json edit after the freeze.
- Security review (5f308f4): expense writes (edit/delete/restore/receipt/comment) need **writable** (current member of a non-deleted group, or a share for non-group) — removed members keep read-only access; restore re-runs eligibility; removing a member from a deleted group → 404 (zero-balance check was bypassable); rate-limit key uses the rightmost XFF entry behind a trusted proxy and warns in production without one; login lockout keyed on (email, client).
- Re-review: login lockout adds a per-email ceiling (50 failures/hour, any client) on top of the 5/15 min per (email, client) lock; `GET /download/android`'s per-client limit applies only when `TRUST_PROXY=true` (without it the single shared bucket let 21 downloads lock everyone out; it's a static file).
- Forgot password: `password_resets` (0002), `POST /auth/forgot-password` (always 204, per-client + per-email limits, mail sent after the response) and `POST /auth/reset-password` (single tx: consume token, set password, revoke all sessions; clears login lockouts; no auto-login; 400 INVALID_RESET_TOKEN). Tiny `sendMail` (Resend via fetch or JSON outbox, no deps). Reset link uses existing `APP_ORIGIN` instead of a new `APP_URL` (same value: the web origin). api-client `auth.forgotPassword/resetPassword`, hooks `useForgotPassword`/`useResetPassword`.
- Vercel deploy: receipts in a private Vercel Blob store when `BLOB_READ_WRITE_TOKEN` is set (disk otherwise), streamed through the auth-checked route; rate limits + login-failure counters moved from process memory to Postgres `rate_limits` (0003, atomic upsert, per-minute sweep) so serverless instances share them; forgot-password mail runs in `after()` from `next/server` (bare promises die on Vercel); pg pool sized by `PG_POOL_MAX` with TLS for non-local hosts; migrations run in `vercel-build` against `DATABASE_URL_UNPOOLED` under an advisory lock; added `NEXT_PUBLIC_PLAY_STORE_URL`; `docs/deploy-vercel.md`.
- Account deletion (Play requirement): `DELETE /me {password}` anonymizes instead of deleting rows so others' history stays (0004 adds `status 'deleted'`); requires all balances settled (409 BALANCES_NOT_SETTLED); wrong password shares the login lockout; reuses `removeMemberIn` (removeMember's body, now callable inside a tx); `findOrInvite` refuses deleted rows. Validator `DeleteAccount`, `UserStatus` gains `'deleted'`; api-client `me.delete`, `useDeleteAccount` (clears the cache).
- APK download feature removed (frontend): dropped `GET /download/android`, `MOBILE_RELEASES_DIR` and route()'s `onlyBehindProxy` rate-limit option (its only user).
- Security review (88fbabb..dc802eb): failed-login counters reserve the attempt atomically before scrypt and give it back on success (≤5 concurrent wrong guesses reach verification); `DELETE /me` skips the email-wide cap (victim lockout); session insert conditional on the verified hash (login vs. reset race); migrations use `pg_advisory_xact_lock` per transaction (works via pgbouncer); account deletion scrubs `friend_added` names and email-keyed rate-limit rows; forgot-password limited per (email, client) 3/h + per email 10/h; reset tokens need an active user; privacy page states rate-limit records (IP, email) live ≤1 hour. `peek` removed (unused).
