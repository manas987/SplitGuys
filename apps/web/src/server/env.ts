import { z } from "zod";

// Every key here must also be in apps/web/.env.example (envDrift.test.ts).
export const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Direct (non-pgbouncer) URL for migrations; Neon's Vercel integration sets it. Falls back to DATABASE_URL. */
  DATABASE_URL_UNPOOLED: z.string().optional(),
  PG_POOL_MAX: z.coerce.number().int().min(1).default(5),
  /** Set → receipts go to Vercel Blob (private store); unset → local disk under RECEIPTS_DIR. */
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  /** Google Play listing; read by the frontend (download page badge). Empty = no badge. */
  NEXT_PUBLIC_PLAY_STORE_URL: z.union([z.literal(""), z.url()]).optional(),
  /** Normalised to a bare origin (CSRF compares exactly): pasted whitespace, quotes, a trailing slash or path are dropped. */
  APP_ORIGIN: z
    .preprocess((v) => (typeof v === "string" ? v.trim().replace(/^["']|["']$/g, "") : v), z.url().default("http://localhost:3000"))
    .transform((u) => new URL(u).origin),
  RECEIPTS_DIR: z.string().min(1).default("./.data/receipts"),
  // Empty = unset (.env.example ships RESEND_API_KEY= blank).
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  /** Unset in production = no outbox files; otherwise defaults to ./.data/outbox (see mail/mail.ts). */
  MAIL_OUTBOX_DIR: z.string().optional(),
  /** Ably root key (appId.keyId:secret). Unset = no live pings; everything else works. */
  ABLY_API_KEY: z.string().optional(),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});
export type Env = z.output<typeof EnvSchema>;

/** Parsed on every call (cheap) so tests can change process.env between cases. */
export const env = (): Env => EnvSchema.parse(process.env);
