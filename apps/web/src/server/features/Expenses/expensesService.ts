import { computeShares, formatMoney } from "@repo/core";
import type { ExpenseInput, ExpenseListQuery } from "@repo/validator";
import type { Expense, Page } from "@repo/validator/responses";
import type { z } from "zod";
import { type Db, withTx } from "../../db/client";
import { badRequest, notEligible, notFound } from "../../http/errors";
import { decodeCursor, toPage } from "../../http/pagination";
import { canSeeUser, requireMember } from "../shared/access";
import { createOnce } from "../shared/idempotent";
import { loadExpenses } from "./expenseView";
import { type ExpenseData, lockEligible, logExpenseActivity, requireVisible, requireWritable, writeExpense } from "./expenseWrite";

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
async function prepare(c: Db, me: string, i: Input, alsoLock: string[] = []): Promise<ExpenseData> {
  // Non-group with only me would show up nowhere (no friend, no group), so it's refused.
  if (!i.groupId && involved(i).length < 2) throw notEligible("Pick a group or a friend to split with");
  await lockEligible(c, me, i.groupId, involved(i), alsoLock); // a balance check waits for this write
  const shares = computeShares({ amountMinor: i.amountMinor, payers: i.payers, split: i.split });
  const { payers, split, ...rest } = i;
  return { ...rest, splitType: split.type, splitInput: { payers, split }, shares };
}

export async function getExpense(db: Db, me: string, id: string): Promise<Expense> {
  await requireVisible(db, id, me);
  return (await loadExpenses(db, [id], me))[0]!;
}

export async function createExpense(db: Db, me: string, i: Input): Promise<Expense> {
  const id = await createOnce(db, "expenses", i.id, me, () => withTx(async (c) => {
    const d = await prepare(c, me, i);
    const id = await writeExpense(c, me, d);
    await logExpenseActivity(c, me, "expense_created", id);
    return id;
  }));
  return getExpense(db, me, id);
}

/** Full replace. Not for payments. Eligibility is re-checked against the new group/participants. */
export async function updateExpense(db: Db, me: string, id: string, i: Input): Promise<Expense> {
  await withTx(async (c) => {
    // Read inside the tx and lock the row, so a concurrent edit can't make these notes describe stale values.
    const old = await requireWritable(c, id, me, { live: true, lock: true });
    if (old.isPayment) throw badRequest("Payments cannot be edited; delete and re-record instead");
    const before = await c.query<{ user_id: string; paid_minor: string; owed_minor: string }>(
      "SELECT user_id, paid_minor, owed_minor FROM expense_shares WHERE expense_id = $1", [id]);
    const d = await prepare(c, me, i, before.rows.map((r) => r.user_id)); // people dropped change balance too
    const notes: string[] = [];
    if (BigInt(old.amountMinor) !== d.amountMinor || old.currencyCode !== d.currencyCode)
      notes.push(`Amount changed from ${formatMoney(old.amountMinor, old.currencyCode)} to ${formatMoney(d.amountMinor, d.currencyCode)}`);
    if (old.description !== d.description) notes.push(`Description changed from "${old.description}" to "${d.description}"`);
    if (old.date !== d.date) notes.push(`Date changed from ${old.date} to ${d.date}`);
    notes.push(...(await shareNotes(c, before.rows, d, old.currencyCode)));
    await writeExpense(c, me, d, id);
    // One statement, a microsecond apart: same-tx rows would otherwise tie on created_at and list in random order.
    await c.query(
      `INSERT INTO comments (expense_id, kind, content, created_at)
       SELECT $1, 'system', t.c, now() + t.n * interval '1 microsecond' FROM unnest($2::text[]) WITH ORDINALITY t(c, n)`,
      [id, notes],
    );
    const prevNetByUser = Object.fromEntries(before.rows.map((r) => [r.user_id, String(BigInt(r.paid_minor) - BigInt(r.owed_minor))]));
    await logExpenseActivity(c, me, "expense_updated", id, before.rows.map((r) => r.user_id),
      old.currencyCode === d.currencyCode ? { prevNetByUser } : {}); // a delta across currencies means nothing
  });
  return getExpense(db, me, id);
}

/** "Label: a, b, and 3 more" within the comments' 1000-character limit (a 50-person split with long names). */
function capped(label: string, parts: string[], max = 1000): string {
  for (let n = parts.length; n > 0; n--) {
    const rest = parts.length - n;
    const s = `${label}: ${parts.slice(0, n).join(", ")}${rest ? `, and ${rest} more` : ""}`;
    if (s.length <= max) return s;
  }
  return `${label}: ${parts.length} people`;
}

/** Who paid / who owes changes, per person, so an edit that only moves money between people is never silent. */
async function shareNotes(c: Db, before: { user_id: string; paid_minor: string; owed_minor: string }[], d: ExpenseData, oldCur: string): Promise<string[]> {
  const was = new Map(before.map((r) => [r.user_id, { paid: BigInt(r.paid_minor), owed: BigInt(r.owed_minor) }]));
  const now = new Map(d.shares.map((s) => [s.userId, { paid: s.paidMinor, owed: s.owedMinor }]));
  const ids = [...new Set([...was.keys(), ...now.keys()])];
  const { rows } = await c.query<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ANY($1::uuid[])", [ids]);
  const name = new Map(rows.map((r) => [r.id, r.name]));
  const line = (label: string, k: "paid" | "owed") => {
    const parts = ids
      .filter((id) => (was.get(id)?.[k] ?? 0n) !== (now.get(id)?.[k] ?? 0n))
      .sort((x, y) => (name.get(x) ?? "").localeCompare(name.get(y) ?? ""))
      .map((id) => `${name.get(id) ?? "Someone"} ${formatMoney(was.get(id)?.[k] ?? 0n, oldCur)} → ${formatMoney(now.get(id)?.[k] ?? 0n, d.currencyCode)}`);
    return parts.length ? [capped(label, parts)] : [];
  };
  return [...line("Paid by changed", "paid"), ...line("Shares changed", "owed")];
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
    if (!(await canSeeUser(db, me, q.friendId))) throw notFound();
    vals.push(me, q.friendId);
    where = `EXISTS (SELECT 1 FROM expense_shares s1 WHERE s1.expense_id = e.id AND s1.user_id = $1)
      AND EXISTS (SELECT 1 FROM expense_shares s2 WHERE s2.expense_id = e.id AND s2.user_id = $2)`;
  } else {
    vals.push(me);
    // Same rule as visibleTo (a share, or a current member), but driven by two indexed id sets instead of a
    // per-row check over the whole expenses table.
    where = `e.id IN (SELECT expense_id FROM expense_shares WHERE user_id = $1
      UNION SELECT id FROM expenses WHERE group_id IN (SELECT group_id FROM group_members WHERE user_id = $1))`;
  }
  // A deleted group's expenses only show inside that group (where it can be restored).
  if (!q.groupId) where += " AND NOT EXISTS (SELECT 1 FROM groups dg WHERE dg.id = e.group_id AND dg.deleted_at IS NOT NULL)";
  if (q.q) {
    // ponytail: ILIKE scan, no index; add a pg_trgm GIN index if search gets slow.
    vals.push(`%${q.q.replace(/[\\%_]/g, "\\$&")}%`);
    where += ` AND (e.description ILIKE $${vals.length} OR e.details ILIKE $${vals.length})`;
  }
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
