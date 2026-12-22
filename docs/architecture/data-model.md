# Data model

> Every Postgres table, column, constraint and trigger, from `apps/web/src/server/db/migrations/*.sql`. Last verified against code: 2026-12-22.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/db/migrations/0001_init.sql` | users, sessions, friendships, groups, group_members, expenses, expense_shares, balance trigger, comments, receipts, activities |
| `.../0002_password_resets.sql` | password_resets (dropped again in 0005) |
| `.../0003_rate_limits.sql` | rate_limits |
| `.../0004_deleted_users.sql` | adds `'deleted'` to `users.status` |
| `.../0005_email_first_auth.sql` | email_codes; drops password_resets and `users.password_hash` |
| `.../0006_imports.sql` | imports |
| `.../0007_simplify_off_by_default.sql` | `groups.simplify_debts` default → false |
| `.../0008_group_invites.sql` | `groups.invite_code` |
| `.../0009_deleted_users_check.sql` | `users_deleted_email` CHECK (NOT VALID) |
| `.../0010_group_cover.sql` | `groups.cover_key` (nullable) |
| `apps/web/src/server/db/migrate.ts` | applies files in name order, one advisory-locked tx each; tracks `schema_migrations(name, applied_at)` |
| `apps/web/src/server/db/client.ts` | `pool()`, `withTx()`, `retryDead()` |
| `apps/web/src/server/db/seed.ts` | demo data via the services; refuses when `NODE_ENV=production`; TRUNCATEs every table first |

## How it works
1. `migrate()` (`db/migrate.ts:27`) creates `schema_migrations`, then for each `*.sql` sorted by name: BEGIN → `pg_advisory_xact_lock(7301918)` → skip if already recorded → run file → record. Overlapping deploys apply each file once.
2. Run by `bun run db:migrate` and on every Vercel build (`apps/web/package.json` `vercel-build`). Uses `DATABASE_URL_UNPOOLED` when set.
3. `pg` has no int8 type parser: `bigint` columns and `SUM()` arrive as strings and services wrap them in `BigInt(...)` (`db/client.ts:4`).

## Tables

### users
| Column | Type / constraint |
|---|---|
| id | uuid PK, `gen_random_uuid()` |
| email | text NOT NULL, `= lower(email)`, ≤254 chars, UNIQUE index `users_email_key` |
| name | text NOT NULL, 1..100 chars |
| status | `'active' \| 'invited' \| 'deleted'` (default `active`) |
| default_currency | `^[A-Z]{3}$`, default `USD` |
| created_at / updated_at | timestamptz |

- `invited` = placeholder made when someone adds an unknown email (`features/shared/users.ts` `findOrInvite`). Claimed on first sign-in, keeping its id (`EmailAuth/emailAuthService.ts` `verify`).
- `deleted` = anonymised account: name `Deleted user`, email `deleted+<id>@invalid` (`Me/deleteAccount.ts`). The row stays so history resolves.
- `users_deleted_email` CHECK (NOT VALID, so only new and changed rows): `status = 'deleted'` ⇔ email is `deleted+<id>@invalid`.
- Only `active` users resolve from a session (`http/auth.ts` `resolveUser`).

### sessions
`token_hash bytea PK` (SHA-256 of an opaque 32-byte token), `user_id → users ON DELETE CASCADE`, `created_at`, `expires_at` (30 days). Index on `user_id`. Expired rows are deleted lazily at sign-in (`Auth/authService.ts`).

### email_codes
`email text PK`, `code_hash bytea` (sha256 of `email:code`), `attempts int` (code dies at 5), `expires_at` (10 min). One live code per email; reissue overwrites.

### rate_limits
`key text PK`, `reset_at timestamptz` (window end), `count int`. Index on `reset_at` for the sweep. See [auth-and-security.md](auth-and-security.md).

### friendships
One row per unordered pair: `user_low`, `user_high` (both → users ON DELETE CASCADE), `created_at`. PK `(user_low, user_high)`, `CHECK user_low < user_high`, index on `user_high`. Code orders the pair with `pair()` (`shared/access.ts`).

### groups
| Column | Type / constraint |
|---|---|
| id | uuid PK |
| name | 1..100 chars |
| type | `home \| trip \| couple \| other` (default `other`) |
| simplify_debts | boolean, default **false** since 0007 (was true) |
| default_currency | `^[A-Z]{3}$` |
| created_by | → users |
| invite_code | uuid UNIQUE, NULL = no join link yet (0008) |
| cover_key | `<uuid>.<ext>` in the receipts store, NULL = no cover photo (0010). Exposed only as `coverUrl` (`/api/groups/:id/cover?v=<md5 prefix>`) |
| created_at / updated_at | |
| deleted_at / deleted_by | soft delete; `CHECK (deleted_at IS NULL) = (deleted_by IS NULL)` |

### group_members
`(group_id → groups CASCADE, user_id → users CASCADE)` PK, `joined_at`. Index on `user_id`. Removal is a hard DELETE.

### expenses (payments too)
| Column | Type / constraint |
|---|---|
| id | uuid PK (client may choose it, for retry-safe creates) |
| group_id | → groups, NULL = non-group (friends) expense |
| description | 1..140 chars |
| details | ≤2000 chars, nullable |
| category | text, default `general`; validated in app against `@repo/core` CATEGORIES, not in SQL |
| amount_minor | bigint, `> 0 AND <= 100000000000` |
| currency_code | `^[A-Z]{3}$` |
| date | date (no time) |
| is_payment | boolean; `CHECK is_payment = (split_type = 'payment')` |
| split_type | `equal \| exact \| percent \| shares \| adjustment \| payment` |
| split_input | jsonb: raw `{payers, split}` as submitted (money as strings), to re-open the editor |
| created_by / updated_by | → users |
| created_at / updated_at | |
| deleted_at / deleted_by | soft delete, paired CHECK |

Index `(group_id, date DESC, created_at DESC, id DESC)` (`expenses_group_page_idx`, 0011) matches the keyset page order.

### expense_shares
`(expense_id → expenses CASCADE, user_id → users)` PK, `paid_minor bigint ≥0`, `owed_minor bigint ≥0`, `CHECK paid_minor > 0 OR owed_minor > 0`. Index `(user_id, expense_id)`.

**Balance trigger** (`0001_init.sql:86-104`): `check_expense_balanced()` raises `check_violation` unless Σpaid = Σowed = `amount_minor`. Two `CONSTRAINT TRIGGER`s, `DEFERRABLE INITIALLY DEFERRED`: on expense_shares (insert/update/delete) and on expenses (insert, update of amount_minor). They fire at COMMIT, so the expense and its shares can be written in any order inside `withTx`.

### comments
`id`, `expense_id → expenses CASCADE`, `user_id → users` (NULL for system comments), `kind 'user'|'system'` with `CHECK (kind='user') = (user_id IS NOT NULL)`, `content` 1..1000, `created_at`, `deleted_at` (soft delete, no `deleted_by`). Index `(expense_id, created_at)`.

### receipts
`id`, `expense_id` UNIQUE → expenses CASCADE (one per expense), `storage_key` UNIQUE (server-made `<uuid>.<ext>`), `mime_type` jpeg/png/webp, `size_bytes` 1..5242880, `uploaded_by → users`, `created_at`.

### activities
`id`, `actor_id → users`, `type` (14 values: `expense_created|updated|deleted|restored`, `payment_created`, `comment_created`, `group_created|updated|deleted|restored`, `member_added|removed`, `friend_added|removed`), `group_id → groups CASCADE`, `expense_id → expenses CASCADE`, `payload jsonb` (amounts as strings, `netByUser`), `visible_to uuid[]` (snapshot at write time), `created_at`. Indexes: GIN on `visible_to` (query with `visible_to @> ARRAY[$me]`), `(created_at DESC, id DESC)`.

### imports
`(user_id, file_hash)` PK (sha256 of the CSV text), `group_id → groups`, `created_at`. Stops the same file being imported twice by one user.

### Dropped
`password_resets` (0002, dropped 0005) and `users.password_hash` (dropped 0005 with its CHECK). Sign-in is email-code only.

## Rules and invariants
- Money is `bigint` minor units everywhere; never numeric/float. Sum rule enforced by the deferred trigger above.
- Soft delete: `groups`, `expenses`, `comments` set `deleted_at`. Balance queries skip deleted expenses and expenses in deleted groups (`features/shared/ledger.ts:36`). Users are anonymised, never deleted (FKs from expenses/shares have no cascade).
- Hard delete: sessions, friendships, group_members, receipts (row + file), email_codes, rate_limits.
- `visible_to` is not recomputed: someone removed from a group still sees older activity.
- Emails are stored lower-case (CHECK); validators lower-case input.

## Tests
`db/migrate.test.ts` (ordering, locking, idempotence), `db/client.test.ts` (`poolConfig`, `retryDead`, `isReadOnly`), `db/seed.test.ts`. Trigger behaviour is exercised through `Expenses/expensesService.test.ts`. Tests need `TEST_DATABASE_URL` (`server/test/preload.ts`).

## Gotchas
- `status = 'invited'` users have no auth artefacts; before 0005 a CHECK tied status to `password_hash`. Now 0009 ties `deleted` to the anonymized email, and login filters on `active`.
- Comments and receipts on soft-deleted expenses are kept (cascade only on hard delete, which never happens in app code).
- `seed.ts` TRUNCATEs every table: never point it at production.

## Known issues
None.
