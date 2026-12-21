import { isCategory } from "@repo/core";
import { z } from "zod";
import {
  AmountMinor,
  CurrencyCode,
  IsoDate,
  MinorString,
  PageQuery,
  SignedMinorString,
  Uuid,
} from "./common";

const entries = <T extends z.ZodRawShape>(shape: T) =>
  z
    .array(z.object({ userId: Uuid, ...shape }))
    .min(1)
    .max(50);

export const Payer = z.object({ userId: Uuid, amountMinor: MinorString });
export const Split = z.discriminatedUnion("type", [
  z.object({ type: z.literal("equal"), userIds: z.array(Uuid).min(1).max(50) }),
  z.object({
    type: z.literal("exact"),
    entries: entries({ amountMinor: MinorString }),
  }),
  z.object({
    type: z.literal("percent"),
    entries: entries({ basisPoints: z.number().int().min(0).max(10000) }),
  }),
  z.object({
    type: z.literal("shares"),
    entries: entries({ shares: z.number().int().min(0).max(1000) }),
  }),
  z.object({
    type: z.literal("adjustment"),
    entries: entries({ adjustmentMinor: SignedMinorString }),
  }),
]);

export const ExpenseInput = z.object({
  /** Client-chosen id: makes a create safe to retry (offline queue). */
  id: Uuid.optional(),
  groupId: Uuid.nullable(),
  description: z.string().trim().min(1).max(140),
  details: z.string().max(2000).optional(),
  category: z
    .string()
    .refine(isCategory, "Unknown category")
    .default("general"),
  currencyCode: CurrencyCode,
  amountMinor: AmountMinor,
  date: IsoDate,
  // One payer per expense (product rule). Still an array on the wire; old multi-payer rows stay readable.
  payers: z.array(Payer).length(1, "An expense has one payer"),
  split: Split,
});

// Neither groupId nor friendId = all my expenses. q: text search over description + details (blank = none).
export const ExpenseListQuery = PageQuery.extend({
  groupId: Uuid.optional(),
  friendId: Uuid.optional(),
  q: z.preprocess((v) => (typeof v === "string" ? v.trim() || undefined : v), z.string().max(100).optional()),
});

export const PaymentInput = z
  .object({
    id: Uuid.optional(),
    groupId: Uuid.nullable(),
    fromUserId: Uuid,
    toUserId: Uuid,
    amountMinor: AmountMinor,
    currencyCode: CurrencyCode,
    date: IsoDate,
    details: z.string().max(2000).optional(),
  })
  .refine((p) => p.fromUserId !== p.toUserId, {
    message: "Cannot pay yourself",
    path: ["toUserId"],
  });
