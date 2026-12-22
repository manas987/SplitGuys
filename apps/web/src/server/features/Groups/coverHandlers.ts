import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import { readImageUpload, UPLOAD_LIMIT } from "../Receipts/handlers";
import * as svc from "./coverService";

export const COVER_LIMIT = { ...UPLOAD_LIMIT, name: "group-cover" };

export async function upload({ req, user, params }: C) {
  await svc.requireCoverAccess(pool(), user.id, params.id!); // before buffering up to 4 MB of a stranger's body
  return json(await svc.uploadCover(pool(), user.id, params.id!, await readImageUpload(req, "Cover photo")), { status: 201 });
}

export const remove = async ({ user, params }: C) => { await svc.removeCover(pool(), user.id, params.id!); };

/** coverUrl carries ?v=<hash of the key>, so a given URL never changes bytes: cache it for good. */
export async function get({ user, params }: C) {
  const r = await svc.getCover(pool(), user.id, params.id!);
  return new Response(r.bytes, {
    headers: {
      "content-type": r.mimeType,
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
