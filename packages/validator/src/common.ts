import { isCurrency } from "@repo/core";
import { z } from "zod";

export const Uuid = z.uuid();
/** Any 8-4-4-4-12 hex id (route params, cursors, join links); looser than `Uuid`, which checks the RFC version bits. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Receipt upload cap, checked by the server and before upload on web. */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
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
export const Name = z.string().trim().min(1).max(100);
