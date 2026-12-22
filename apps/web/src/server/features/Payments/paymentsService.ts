import { formatMoney, friendBalances, paymentShares } from "@repo/core";
import type { PaymentInput } from "@repo/validator";
import type { Expense } from "@repo/validator/responses";
import type { z } from "zod";
import { type Db, withTx } from "../../db/client";
import { getExpense } from "../Expenses/expensesService";
import { overpayment } from "../../http/errors";
import { createOnce } from "../shared/idempotent";
import { groupDebts, loadLedger } from "../shared/ledger";
import { compareStored } from "../Expenses/sameContent";
import { lockEligible, logExpenseActivity, writeExpense } from "../Expenses/expenseWrite";

/**
 * Settle up: an expense with is_payment where `from` paid and `to` owes the amount.
 * Group: me + both parties are members. No group: I'm a party and the two are friends.
 */
export async function createPayment(db: Db, me: string, p: z.output<typeof PaymentInput>): Promise<Expense> {
  const amount = String(p.amountMinor);
  const data = {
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
  };
  const id = await createOnce(db, "expenses", p.id, me, () => withTx(async (c) => {
    // One payment at a time per group (simplified debts of different pairs share nets) or per non-group pair,
    // so two can't both pay off the same debt.
    const scope = p.groupId ? `pay:${p.groupId}` : `pay:null:${[p.fromUserId, p.toUserId].sort()}`;
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [scope]);
    await lockEligible(c, me, p.groupId, [p.fromUserId, p.toUserId]);
    await requireOwed(c, p);
    const id = await writeExpense(c, me, { ...data, shares: paymentShares(p.fromUserId, p.toUserId, p.amountMinor) });
    await logExpenseActivity(c, me, "payment_created", id);
    return id;
  }), async (id) => (await compareStored(db, id, data)).same);
  return getExpense(db, me, id);
}

/**
 * No overpaying: at most what `from` owes `to` right now, in the debts the group settles (the same list the
 * group and friend pages show), or pairwise outside groups.
 */
export async function requireOwed(
  c: Db,
  p: { groupId: string | null; fromUserId: string; toUserId: string; currencyCode: string; amountMinor: bigint },
): Promise<void> {
  const owed = p.groupId
    ? ((await groupDebts(c, [p.groupId])).find(
        (d) => d.fromUserId === p.fromUserId && d.toUserId === p.toUserId && d.currencyCode === p.currencyCode,
      )?.amountMinor ?? 0n)
    : -(
        friendBalances((await loadLedger(c, { userId: p.fromUserId })).filter((e) => e.groupId === null), p.fromUserId)
          .get(p.toUserId)
          ?.find((m) => m.currencyCode === p.currencyCode)?.amountMinor ?? 0n
      );
  if (p.amountMinor > owed)
    throw overpayment(owed > 0n ? `That's more than the ${formatMoney(owed, p.currencyCode)} owed` : "That balance is already settled");
}
