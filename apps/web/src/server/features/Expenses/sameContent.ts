// Compares a client's write with the stored expense: replayed creates and stale edits need to know.
import type { Db } from "../../db/client";
import { stringify } from "../../http/json";
import type { ExpenseData } from "./expenseWrite";

/**
 * same: every field matches. money: amount, currency, payers and split match.
 * fresh: the row is still the version `base` (its updatedAt). edited: changed since it was created.
 */
export async function compareStored(db: Db, id: string, d: Omit<ExpenseData, "shares">, base: string | null = null) {
  const { rows } = await db.query<{ same: boolean; money: boolean; fresh: boolean; edited: boolean }>(
    `SELECT money, money AND group_id IS NOT DISTINCT FROM $5 AND description = $6 AND details IS NOT DISTINCT FROM $7
       AND category = $8 AND date = $9::date AND split_type = $10 AS same,
       COALESCE(updated_at = $11::timestamptz, false) AS fresh, updated_at <> created_at AS edited
     FROM (SELECT *, amount_minor = $2 AND currency_code = $3 AND split_input = $4::jsonb AS money
           FROM expenses WHERE id = $1) e`,
    [id, String(d.amountMinor), d.currencyCode, stringify(d.splitInput), d.groupId, d.description, d.details ?? null,
      d.category, d.date, d.splitType, base],
  );
  return rows[0]!;
}
