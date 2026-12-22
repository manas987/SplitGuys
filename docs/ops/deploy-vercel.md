# Deploying the web app + API to Vercel

`apps/web` (Next.js: UI + `/api/*`) runs on Vercel, with Neon Postgres and a private Vercel Blob
store for receipts. Rate limits live in Postgres, so any number of function instances share them.

> **⚠ Preview deployments run migrations too.** Every deploy, including Preview, runs
> `vercel-build`, which migrates whatever `DATABASE_URL_UNPOOLED`/`DATABASE_URL` points at.
> Preview must **never** point at the production database: enable Neon's
> **branch-per-preview** in the integration (step 2), or set the Preview-environment
> `DATABASE_URL`/`DATABASE_URL_UNPOOLED` to a separate Neon branch.

## 1. Create the Vercel project

1. Push the repo to GitHub, then **Vercel → Add New → Project → Import** it.
2. **Root Directory:** `apps/web` (enable "Include files outside the root directory", the default,
   so the `packages/*` workspaces are available). Framework preset: **Next.js**.
3. Build/install commands: leave the defaults. Vercel sees the root `bun.lock` and runs `bun install`;
   `apps/web/vercel.json` sets the build command to `bun run vercel-build`, which
   **runs migrations, then `next build`** (see §5).
4. Don't deploy yet: add storage and env vars first. (If the first deploy already ran and failed, that's fine.)

## 2. Add Neon Postgres (Vercel Marketplace)

Project → **Storage → Create Database → Neon** (Marketplace) → connect it to the project for
Production + Preview (+ Development if you like). The integration sets, among others:

| Var | What it is | Used for |
| --- | --- | --- |
| `DATABASE_URL` | **pooled** URL (host contains `-pooler`, `sslmode=require`) | the app at runtime |
| `DATABASE_URL_UNPOOLED` | **direct** URL | migrations (preferred for DDL; the pooled URL also works) |

Nothing to do by hand: both names are exactly what the app reads. **Required:** enable the
integration's "create a database branch per Preview deployment" (or give the Preview environment
its own branch's URLs), because previews run migrations (see the warning at the top).

## 3. Create a Blob store

Project → **Storage → Create → Blob** → connect to the project. This sets `BLOB_READ_WRITE_TOKEN`.
Receipts are uploaded with `access: "private"` under an unguessable `receipts/<uuid>.<ext>` path;
clients only ever see `/api/receipts/:id`, which checks access and streams the bytes.
Without the token the app writes to local disk, which is read-only on Vercel: uploads would fail.

## 4. Environment variables

Project → **Settings → Environment Variables** (Production; repeat for Preview with its own origin if wanted):

| Var | Value | Notes |
| --- | --- | --- |
| `DATABASE_URL` | set by Neon | pooled |
| `DATABASE_URL_UNPOOLED` | set by Neon | direct, migrations only |
| `BLOB_READ_WRITE_TOKEN` | set by Blob | required on Vercel |
| `APP_ORIGIN` | `https://<project>.vercel.app` (or your domain) | exact origin, no trailing slash; CSRF check + `Secure` cookies use it |
| `TRUST_PROXY` | `true` | Vercel's edge sets `x-forwarded-for` to the client IP; without it all clients share one rate-limit bucket |
| `RESEND_API_KEY` | from resend.com | **required**: without it (and `MAIL_FROM`) sign-in codes are dropped and nobody can sign in |
| `MAIL_FROM` | e.g. `SplitGuys <no-reply@yourdomain.com>` | domain must be verified in Resend |
| `NEXT_PUBLIC_PLAY_STORE_URL` | Play listing URL, or leave unset | read at build time: redeploy after changing it |
| `PG_POOL_MAX` | optional, default `5` | connections per function instance; keep small |

Do **not** set on Vercel: `MAIL_OUTBOX_DIR` (writes files; unset in production means no outbox),
`RECEIPTS_DIR`, `TEST_DATABASE_URL`, `E2E_DATABASE_URL`. `NODE_ENV` is set by Vercel.

## 5. Migrations

`bun run vercel-build` = `bun src/server/db/migrate.ts && next build`. The migrator uses
`DATABASE_URL_UNPOOLED` (falls back to `DATABASE_URL`), applies only files not yet in
`schema_migrations`, each in a transaction holding a transaction-scoped advisory lock that
re-checks `schema_migrations`, so it's safe on every deploy, when two deploys overlap, and even
through Neon's pooled (pgbouncer) URL. A failing migration fails the build, so a broken schema
never goes live. To run by hand: `DATABASE_URL=<direct url> DATABASE_URL_UNPOOLED= bun run db:migrate` in `apps/web` (the migrator prefers `DATABASE_URL_UNPOOLED`). Migrations must be expand-only: the previous deploy (and an instant rollback) runs against the new schema, so drop columns or tables only in a later deploy. Never edit an applied file.

## 6. Seeding

**Never run `bun run db:seed` against production.** It truncates every table. It refuses when
`NODE_ENV=production`, when `BLOB_READ_WRITE_TOKEN` is set, or when the database host isn't local (override with
`SEED_ALLOW_REMOTE=<host>`). Production starts empty; users sign up. For a demo preview, seed only a
separate Neon branch, from your machine: `DATABASE_URL=<branch direct url> SEED_ALLOW_REMOTE=<branch host> bun run db:seed`.

## 7. First deploy and verify

1. **Deployments → Redeploy** (or push to the production branch). In the build log expect
   `applied: 0001_init.sql … <latest>.sql` (later: `up to date`).
2. `curl https://<project>.vercel.app/api/health` → 200.
3. In the browser: sign up, log in, add an expense, upload a receipt and open it (served from
   `/api/receipts/<id>`; the Blob dashboard shows `receipts/<uuid>.jpg`, private).
4. Sign in with your real email → the 6-digit code arrives (check Resend's log if not).
5. Request 6 codes in an hour from one browser → 429 with `Retry-After` (counters live in `rate_limits`, shared across instances).
6. Mobile app: build with `EXPO_PUBLIC_API_URL=https://<project>.vercel.app`.

## Local production-ish check

```
cd apps/web && NODE_ENV=production bun run build && bunx next start --port 3100
```
No Blob token locally → receipts go to `RECEIPTS_DIR` on disk; that's expected.
