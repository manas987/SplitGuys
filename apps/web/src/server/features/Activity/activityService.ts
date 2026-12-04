import type { Activity, Page } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { decodeCursor, toPage } from "../../http/pagination";
import { iso } from "../Expenses/expenseView";

type Row = Omit<Activity, "myEffect"> & { sortKey: string };

/** My share of an expense event: + = I'm owed more. Deleting reverses the effect. */
function myEffect(a: Row, me: string): Activity["myEffect"] {
  const p = a.payload as { netByUser?: Record<string, string>; currencyCode?: string };
  const net = p.netByUser?.[me];
  if (!net || !p.currencyCode || net === "0") return null;
  const v = a.type === "expense_deleted" ? -BigInt(net) : BigInt(net);
  return { currencyCode: p.currencyCode, amountMinor: String(v) };
}

export async function listActivity(
  db: Db,
  me: string,
  q: { limit: number; cursor?: string | null },
): Promise<Page<Activity>> {
  const vals: unknown[] = [me, q.limit + 1];
  let after = "";
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    vals.push(c.sortKey, c.id);
    after = "AND (a.created_at, a.id) < ($3::timestamptz, $4::uuid)";
  }
  const { rows } = await db.query<Row>(
    `SELECT a.id, a.type, a.group_id AS "groupId", a.expense_id AS "expenseId", a.payload,
       ${iso("a.created_at")} AS "createdAt", a.created_at::text AS "sortKey",
       json_build_object('id', u.id, 'name', u.name, 'email', u.email, 'status', u.status) AS actor
     FROM activities a JOIN users u ON u.id = a.actor_id
     WHERE a.visible_to @> ARRAY[$1]::uuid[] ${after}
     ORDER BY a.created_at DESC, a.id DESC LIMIT $2`,
    vals,
  );
  const page = toPage(rows, q.limit, (r) => r.sortKey);
  return {
    items: page.items.map((r) => {
      const { sortKey: _, ...a } = r;
      return { ...a, myEffect: myEffect(r, me) };
    }),
    nextCursor: page.nextCursor,
  };
}
