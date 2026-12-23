// Group cover photo (F-13): any member may set or remove it. Bytes live in the receipts store (server/storage.ts),
// typed by magic bytes only; same 4 MB / JPEG-PNG-WebP rules and replace-then-clean-up order as receipts.
import { stripMeta } from "../../security/stripMeta";
import { MAX_RECEIPT_BYTES } from "@repo/validator";
import type { GroupDetail } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { HttpError, notFound } from "../../http/errors";
import { sniffImageMime } from "../../security/sniffImage";
import { deleteFile, dropUnused, mimeOf, readFile, saveFile } from "../../storage";
import { tooLarge } from "../Receipts/receiptsService";
import { logActivity } from "../shared/activity";
import { memberIds, requireMember } from "../shared/access";
import { groupDetail } from "./groupView";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Swaps cover_key inside a tx (live groups only), logs it, and returns the replaced key. */
async function setCover(db: Db, me: string, groupId: string, key: string | null): Promise<{ old: string | null }> {
  return withTx(async (c) => {
    if ((await requireMember(c, groupId, me, "group")).deletedAt) throw notFound();
    const { rows } = await c.query<{ old: string | null }>(
      `UPDATE groups g SET cover_key = $2, updated_at = now() FROM (SELECT cover_key FROM groups WHERE id = $1 FOR UPDATE) prev
       WHERE g.id = $1 RETURNING prev.cover_key AS old`,
      [groupId, key],
    );
    const old = rows[0]?.old ?? null;
    if (key || old) await logActivity(c, { actorId: me, type: "group_updated", groupId, payload: { changes: { cover: !!key } }, visibleTo: await memberIds(c, groupId) });
    return { old };
  });
}

// After commit the new state is live: a failed cleanup only leaves an orphan file.
const cleanUp = (key: string | null) => key && deleteFile(key).catch((e) => console.error("cover cleanup failed", e));

/** Members of a live group only; the handler calls this before reading the upload body. */
export async function requireCoverAccess(db: Db, me: string, groupId: string): Promise<void> {
  if ((await requireMember(db, groupId, me)).deletedAt) throw notFound();
}

export async function uploadCover(db: Db, me: string, groupId: string, bytes: Uint8Array): Promise<GroupDetail> {
  await requireCoverAccess(db, me, groupId); // strangers and deleted groups: 404 before any storage write
  if (bytes.byteLength > MAX_RECEIPT_BYTES) throw tooLarge("Cover photo");
  const mime = sniffImageMime(bytes);
  if (!mime) throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Cover photo must be a JPEG, PNG or WebP image");
  bytes = stripMeta(bytes, mime); // no GPS/camera data to every member (hunt #77)
  const key = await saveFile(bytes, EXT[mime]);
  let old: string | null;
  try {
    ({ old } = await setCover(db, me, groupId, key));
  } catch (e) {
    await dropUnused(db, key, "SELECT 1 FROM groups WHERE cover_key = $1"); // a landed COMMIT keeps its file (hunt #79)
    throw e;
  }
  await cleanUp(old);
  return groupDetail(db, groupId, me);
}

export async function removeCover(db: Db, me: string, groupId: string): Promise<void> {
  await cleanUp((await setCover(db, me, groupId, null)).old);
}

/** Members only (deleted groups too, like the rest of the group page). */
export async function getCover(db: Db, me: string, groupId: string) {
  await requireMember(db, groupId, me);
  const { rows } = await db.query<{ cover_key: string | null }>("SELECT cover_key FROM groups WHERE id = $1", [groupId]);
  const key = rows[0]?.cover_key;
  if (!key) throw notFound();
  // A replace can clean up the old file between these two reads: that's a 404, not a 500.
  return { mimeType: mimeOf(key), bytes: await readFile(key).catch((e) => { console.error("cover read failed", e); throw notFound(); }) };
}
