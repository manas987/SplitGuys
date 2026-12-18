import type { SpendingRow } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { decodeCursor, encodeCursor } from "../../http/pagination";

/**
 * My share (owed) of every live, non-payment expense, oldest first, in pages keyed on (date, id).
 * The device fetches every page and aggregates, so filters are instant and work offline; paging only
 * keeps each response bounded (T-08).
 */
export async function listSpending(db: Db, me: string, q: { limit: number; cursor?: string }): Promise<{ rows: SpendingRow[]; nextCursor: string | null }> {
  const after = q.cursor ? decodeCursor(q.cursor) : null;
  const { rows } = await db.query<SpendingRow>(
    `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.description, e.category, e.group_id AS "groupId",
            g.name AS "groupName", e.currency_code AS "currencyCode", s.owed_minor::text AS "minor"
       FROM expense_shares s
       JOIN expenses e ON e.id = s.expense_id
       LEFT JOIN groups g ON g.id = e.group_id
      WHERE s.user_id = $1 AND s.owed_minor > 0 AND NOT e.is_payment AND e.deleted_at IS NULL AND g.deleted_at IS NULL
        AND ($2::date IS NULL OR (e.date, e.id) > ($2::date, $3::uuid))
      ORDER BY e.date, e.id
      LIMIT $4`,
    [me, after?.sortKey ?? null, after?.id ?? null, q.limit + 1],
  );
  const page = rows.slice(0, q.limit);
  const last = page.at(-1);
  return { rows: page, nextCursor: rows.length > q.limit && last ? encodeCursor(last.date, last.id) : null };
}
