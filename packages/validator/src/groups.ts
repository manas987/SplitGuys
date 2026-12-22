import { MAX_PEOPLE } from "@repo/core";
import { z } from "zod";
import { CurrencyCode, Email, Name, Uuid } from "./common";

export const GroupType = z.enum(["home", "trip", "couple", "other"]);
export type GroupType = z.output<typeof GroupType>;
export const CreateGroup = z.object({
  /** Client-made id: a retry after a lost response returns the same group instead of a second one (hunt #34). */
  id: Uuid.optional(),
  name: Name,
  type: GroupType.default("other"),
  defaultCurrency: CurrencyCode.optional(),
  memberIds: z.array(Uuid).max(MAX_PEOPLE).default([]),
});
export const UpdateGroup = z.object({
  name: Name.optional(),
  type: GroupType.optional(),
  simplifyDebts: z.boolean().optional(),
  defaultCurrency: CurrencyCode.optional(),
});
export const AddMember = z.union([
  z.object({ userId: Uuid }),
  z.object({ email: Email, name: Name.optional() }),
]);
