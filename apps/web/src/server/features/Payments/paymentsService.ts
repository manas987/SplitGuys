import { paymentShares } from "@repo/core";
import type { PaymentInput } from "@repo/validator";
import type { Expense } from "@repo/validator/responses";
import type { z } from "zod";
import { type Db, withTx } from "../../db/client";
import { getExpense } from "../Expenses/expensesService";
import { conflict } from "../../http/errors";
import { createOnce } from "../shared/idempotent";
import { lockEligible, logExpenseActivity, writeExpense } from "../Expenses/expenseWrite";

/**
 * Settle up: an expense with is_payment where `from` paid and `to` owes the amount.
 * Group: me + both parties are members. No group: I'm a party and the two are friends.
 */
export async function createPayment(db: Db, me: string, p: z.output<typeof PaymentInput>): Promise<Expense> {
  const amount = String(p.amountMinor);
  const id = await createOnce(db, "expenses", p.id, me, () => withTx(async (c) => {
    await lockEligible(c, me, p.groupId, [p.fromUserId, p.toUserId]);
    const id = await writeExpense(c, me, {
      id: p.id,
      groupId: p.groupId,
      description: "Payment",
      details: p.details,
      category: "general",
      amountMinor: p.amountMinor,
      currencyCode: p.currencyCode,
      date: p.date,
      splitType: "payment",
      // Stored for completeness; Expense.splitInput is null for payments.
      splitInput: {
        payers: [{ userId: p.fromUserId, amountMinor: amount }],
        split: { type: "exact", entries: [{ userId: p.toUserId, amountMinor: amount }] },
      },
      shares: paymentShares(p.fromUserId, p.toUserId, p.amountMinor),
    });
    await logExpenseActivity(c, me, "payment_created", id);
    return id;
  }));
  // A replayed id must be a payment: one of my normal expenses is not what the client sent.
  const e = await getExpense(db, me, id);
  if (!e.isPayment) throw conflict("ID_TAKEN", "This id is already taken");
  return e;
}
