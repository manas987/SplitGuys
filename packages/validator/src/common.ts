import { isCurrency } from "@repo/core";
import { z } from "zod";

export const Uuid = z.uuid().toLowerCase(); // ids are compared as JS strings (Maps, lock keys)
/** Any 8-4-4-4-12 hex id (route params, cursors, join links); looser than `Uuid`, which checks the RFC version bits. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Receipt upload cap, checked by the server and before upload on web. */
// 4 MB: Vercel rejects request bodies over 4.5 MB before our code runs (with a non-JSON 413).
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;
export const CurrencyCode = z.string().refine(isCurrency, "Unknown currency");

// Money on the wire is a canonical decimal-integer string; the server sees bigint.
export const MinorString = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})$/)
  .transform(BigInt);
export const AmountMinor = MinorString.refine(
  (v) => v > 0n && v <= 100_000_000_000n,
  "Amount must be > 0 and <= 100000000000",
);
export const SignedMinorString = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})$/)
  .transform(BigInt);

// Postgres accepts far more than JS/clients handle; keep dates in a sane range.
export const IsoDate = z.iso
  .date()
  .refine((d) => d >= "1900", "Year must be 1900-9999");
export const PageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
});
/** GET /me/spending: big pages (the device fetches them all and aggregates). */
export const SpendingQuery = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(500),
  cursor: z.string().max(200).optional(),
});
export const Email = z
  .email()
  .max(254)
  .transform((s) => s.toLowerCase());
// No control characters or bidi overrides (shown to other people: "\u202E" would spoof text). ZWJ emoji are fine.
export const Name = z.string().trim().min(1).max(100)
  .refine((s) => !/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(s), "Name has characters that can't be shown")
  // At least one visible character: zero-width and filler characters alone render as a blank name (hunt #53).
  .refine((s) => /[\p{L}\p{N}\p{S}\p{P}]/u.test(s.replace(/[\u115F\u1160\u3164\uFFA0\u2800]/g, "")), "Name can't be blank");
/** Free text that may be blank: trimmed, and "" means not given. */
export const OptionalText = (max: number) => z.string().trim().max(max).transform((s) => s || undefined).optional();
