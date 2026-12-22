import { pool } from "../../db/client";
import { badRequest } from "../../http/errors";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import { requireWritable } from "../Expenses/expenseWrite";
import * as svc from "./receiptsService";

export const UPLOAD_LIMIT = { name: "receipt", limit: 30, windowMs: 3_600_000, per: "user" as const };
const MAX_BODY = svc.MAX_RECEIPT_BYTES + 64 * 1024; // multipart overhead

/** Multipart field `file` (≤4 MB). Rejects by Content-Length before formData() buffers anything, then re-checks the file size. */
export async function readImageUpload(req: Request, what = "Receipt"): Promise<Uint8Array> {
  const len = Number(req.headers.get("content-length"));
  if (!len || len > MAX_BODY) throw svc.tooLarge(what);
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof Blob)) throw badRequest("Multipart field 'file' is required");
  if (file.size > svc.MAX_RECEIPT_BYTES) throw svc.tooLarge(what);
  return new Uint8Array(await file.arrayBuffer());
}

export async function upload({ req, user, params }: C) {
  await requireWritable(pool(), params.id!, user.id, { live: true }); // before buffering a stranger's body
  return json(await svc.uploadReceipt(pool(), user.id, params.id!, await readImageUpload(req)), { status: 201 });
}

export const remove = ({ user, params }: C) => svc.removeReceipt(pool(), user.id, params.id!);

export async function get({ user, params }: C) {
  const r = await svc.getReceipt(pool(), user.id, params.id!);
  return new Response(r.bytes, {
    headers: {
      "content-type": r.mimeType,
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cache-control": "private, max-age=3600",
    },
  });
}
