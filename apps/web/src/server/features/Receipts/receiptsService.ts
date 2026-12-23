import { stripMeta } from "../../security/stripMeta";
import { MAX_RECEIPT_BYTES } from "@repo/validator";
import type { Receipt } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { HttpError, notFound } from "../../http/errors";
import { sniffImageMime } from "../../security/sniffImage";
import { deleteFile, dropUnused, readFile, saveFile } from "../../storage";
import { requireWritable } from "../Expenses/expenseWrite";
import { visibleTo } from "../shared/access";

export { MAX_RECEIPT_BYTES };
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export const tooLarge = (what = "Receipt") => new HttpError(413, "PAYLOAD_TOO_LARGE", `${what} must be 4 MB or smaller`);

/** Type comes from magic bytes only. Replaces any existing receipt (row + file). */
export async function uploadReceipt(db: Db, me: string, expenseId: string, bytes: Uint8Array): Promise<Receipt> {
  await requireWritable(db, expenseId, me, { live: true });
  if (bytes.byteLength > MAX_RECEIPT_BYTES) throw tooLarge();
  const mime = sniffImageMime(bytes);
  if (!mime) throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Receipt must be a JPEG, PNG or WebP image");
  bytes = stripMeta(bytes, mime); // no GPS/camera data to every member (hunt #77)
  const key = await saveFile(bytes, EXT[mime]);
  let saved: { id: string; old?: string };
  try {
    saved = await withTx(async (c) => {
      // Again under the expense row lock: a delete or removal that committed meanwhile wins (hunt #66).
      await requireWritable(c, expenseId, me, { live: true, lock: true });
      const prev = await c.query<{ storage_key: string }>(
        "DELETE FROM receipts WHERE expense_id = $1 RETURNING storage_key",
        [expenseId],
      );
      const { rows } = await c.query<{ id: string }>(
        `INSERT INTO receipts (expense_id, storage_key, mime_type, size_bytes, uploaded_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [expenseId, key, mime, bytes.byteLength, me],
      );
      return { id: rows[0]!.id, old: prev.rows[0]?.storage_key };
    });
  } catch (e) {
    // The COMMIT may have landed before the connection dropped: delete only if no row points at it (hunt #79).
    await dropUnused(db, key, "SELECT 1 FROM receipts WHERE storage_key = $1");
    throw e;
  }
  // After commit the new file is live: a failed cleanup only leaves an orphan, never deletes `key`.
  if (saved.old) await deleteFile(saved.old).catch((e) => console.error("receipt cleanup failed", e));
  return { id: saved.id, url: `/api/receipts/${saved.id}` };
}

export async function removeReceipt(db: Db, me: string, expenseId: string): Promise<void> {
  await requireWritable(db, expenseId, me, { live: true });
  const rows = await withTx(async (c) => {
    await requireWritable(c, expenseId, me, { live: true, lock: true }); // a removal meanwhile wins (hunt #66)
    return (await c.query<{ storage_key: string }>("DELETE FROM receipts WHERE expense_id = $1 RETURNING storage_key", [expenseId])).rows;
  });
  // The row is gone either way: a failed file delete only leaves an orphan, not a failed request.
  if (rows[0]) await deleteFile(rows[0].storage_key).catch((e) => console.error("receipt cleanup failed", e));
}

/** Bytes + stored type, only when the receipt's expense is visible to me. */
export async function getReceipt(db: Db, me: string, receiptId: string) {
  const { rows } = await db.query<{ storage_key: string; mime_type: string }>(
    `SELECT r.storage_key, r.mime_type FROM receipts r JOIN expenses e ON e.id = r.expense_id
     WHERE r.id = $1 AND ${visibleTo(2)}`,
    [receiptId, me],
  );
  if (!rows[0]) throw notFound();
  return { mimeType: rows[0].mime_type, bytes: await readFile(rows[0].storage_key).catch((e) => { console.error("receipt read failed", e); throw notFound(); }) };
}
