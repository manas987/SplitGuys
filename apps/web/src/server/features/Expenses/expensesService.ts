import { computeShares, formatMoney } from "@repo/core";
import type { ExpenseInput, ExpenseListQuery } from "@repo/validator";
import type { Expense, Page } from "@repo/validator/responses";
import type { z } from "zod";
import { type Db, withTx } from "../../db/client";
import { badRequest, notFound } from "../../http/errors";
import { decodeCursor, toPage } from "../../http/pagination";
import { areFriends, requireMember, visibleTo } from "../shared/access";
import { alreadyCreated } from "../shared/idempotent";
import { loadExpenses } from "./expenseView";
import { type ExpenseData, checkEligibility, logExpenseActivity, requireVisible, requireWritable, writeExpense } from "./expenseWrite";

export { deleteExpense, restoreExpense } from "./lifecycle";

type Input = z.output<typeof ExpenseInput>;
type ListQuery = Omit<z.output<typeof ExpenseListQuery>, "cursor"> & { cursor?: string | null };

const involved = (i: Input) => [
  ...new Set([
    ...i.payers.map((p) => p.userId),
    ...(i.split.type === "equal" ? i.split.userIds : i.split.entries.map((e) => e.userId)),
  ]),
];

/** Inside the write tx: validate eligibility, then compute shares with core (SplitError → 422 via route()). */
async function prepare(c: Db, me: string, i: Input): Promise<ExpenseData> {
  await checkEligibility(c, me, i.groupId, involved(i));
  const shares = computeShares({ amountMinor: i.amountMinor, payers: i.payers, split: i.split });
  const { payers, split, ...rest } = i;
  return { ...rest, splitType: split.type, splitInput: { payers, split }, shares };
}

export async function getExpense(db: Db, me: string, id: string): Promise<Expense> {
  await requireVisible(db, id, me);
  return (await loadExpenses(db, [id], me))[0]!;
}

export async function createExpense(db: Db, me: string, i: Input): Promise<Expense> {
  if (await alreadyCreated(db, "expenses", i.id, me)) return getExpense(db, me, i.id!);
  const id = await withTx(async (c) => {
    const d = await prepare(c, me, i);
    const id = await writeExpense(c, me, d);
    await logExpenseActivity(c, me, "expense_created", id);
    return id;
  });
  return getExpense(db, me, id);
}

/** Full replace. Not for payments. Eligibility is re-checked against the new group/participants. */
export async function updateExpense(db: Db, me: string, id: string, i: Input): Promise<Expense> {
  const old = await requireWritable(db, id, me);
  if (old.isPayment) throw badRequest("Payments cannot be edited; delete and re-record instead");
  await withTx(async (c) => {
    const d = await prepare(c, me, i);
    const notes: string[] = [];
    if (BigInt(old.amountMinor) !== d.amountMinor || old.currencyCode !== d.currencyCode)
      notes.push(`Amount changed from ${formatMoney(old.amountMinor, old.currencyCode)} to ${formatMoney(d.amountMinor, d.currencyCode)}`);
    if (old.description !== d.description) notes.push(`Description changed from "${old.description}" to "${d.description}"`);
    if (old.date !== d.date) notes.push(`Date changed from ${old.date} to ${d.date}`);
    const before = await c.query<{ user_id: string }>("SELECT user_id FROM expense_shares WHERE expense_id = $1", [id]);
    await writeExpense(c, me, d, id);
    for (const content of notes)
      await c.query("INSERT INTO comments (expense_id, kind, content) VALUES ($1, 'system', $2)", [id, content]);
    await logExpenseActivity(c, me, "expense_updated", id, before.rows.map((r) => r.user_id));
  });
  return getExpense(db, me, id);
}

/** Page of expenses (deleted included), newest date first, then newest created for a group I'm in, a friend, or everything visible to me. */
export async function listExpenses(db: Db, me: string, q: ListQuery): Promise<Page<Expense>> {
  let where: string;
  const vals: unknown[] = [];
  if (q.groupId) {
    await requireMember(db, q.groupId, me);
    vals.push(q.groupId);
    where = "e.group_id = $1";
  } else if (q.friendId) {
    if (!(await areFriends(db, me, q.friendId))) throw notFound();
    vals.push(me, q.friendId);
    where = `EXISTS (SELECT 1 FROM expense_shares s1 WHERE s1.expense_id = e.id AND s1.user_id = $1)
      AND EXISTS (SELECT 1 FROM expense_shares s2 WHERE s2.expense_id = e.id AND s2.user_id = $2)`;
  } else {
    vals.push(me);
    where = visibleTo(1);
  }
  // A deleted group's expenses only show inside that group (where it can be restored).
  if (!q.groupId) where += " AND NOT EXISTS (SELECT 1 FROM groups dg WHERE dg.id = e.group_id AND dg.deleted_at IS NOT NULL)";
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.sortKey)) throw badRequest("Invalid cursor");
    // Same-day rows order by creation time; the cursor row (never hard-deleted) supplies its own position.
    vals.push(c.id);
    where += ` AND (e.date, e.created_at, e.id) < (SELECT date, created_at, id FROM expenses WHERE id = $${vals.length}::uuid)`;
  }
  vals.push(q.limit + 1);
  const { rows } = await db.query<{ id: string; date: string }>(
    `SELECT e.id, e.date::text AS date FROM expenses e WHERE ${where}
     ORDER BY e.date DESC, e.created_at DESC, e.id DESC LIMIT $${vals.length}`,
    vals,
  );
  const page = toPage(rows, q.limit, (r) => r.date);
  return { items: await loadExpenses(db, page.items.map((r) => r.id), me), nextCursor: page.nextCursor };
}
