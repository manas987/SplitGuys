import type { SpendingRow } from "@repo/validator/responses";
import type { Db } from "../../db/client";

/** My share (owed) of every live, non-payment expense, oldest first. Aggregation happens on the device so filters are instant and work offline.
 *  ponytail: returns every row; page or pre-aggregate server-side if someone has tens of thousands of expenses. */
export async function listSpending(db: Db, me: string): Promise<{ rows: SpendingRow[] }> {
  const { rows } = await db.query<SpendingRow>(
    `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.description, e.category, e.group_id AS "groupId",
            g.name AS "groupName", e.currency_code AS "currencyCode", s.owed_minor::text AS "minor"
       FROM expense_shares s
       JOIN expenses e ON e.id = s.expense_id
       LEFT JOIN groups g ON g.id = e.group_id
      WHERE s.user_id = $1 AND s.owed_minor > 0 AND NOT e.is_payment AND e.deleted_at IS NULL AND g.deleted_at IS NULL
      ORDER BY e.date, e.created_at`,
    [me],
  );
  return { rows };
}
