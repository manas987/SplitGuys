// Receipt storage. Vercel Blob (private store) when BLOB_READ_WRITE_TOKEN is set, else local disk
// under RECEIPTS_DIR (dev/tests). Keys are server-generated `${uuid}.${ext}`, never user input;
// blob URLs never leave the server: GET /api/receipts/:id streams the bytes after its auth check.
import { randomUUID } from "node:crypto";
import { mkdir, readFile as read, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { del, get, put } from "@vercel/blob";
import { env } from "./env";
import type { Db } from "./db/client";

type Ext = "jpg" | "png" | "webp";
const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Test seam: tests swap in stubs and never hit the real Blob API. */
export const blobApi = { put, get, del };

const blobOn = () => !!env().BLOB_READ_WRITE_TOKEN;
const dir = () => resolve(env().RECEIPTS_DIR);

function checked(key: string): string {
  if (!KEY.test(key)) throw new Error("invalid storage key");
  return key;
}
const blobPath = (key: string) => `receipts/${checked(key)}`; // uuid v4: 122 random bits, unguessable
const diskPath = (key: string) => join(dir(), checked(key));

export async function saveFile(bytes: Uint8Array, ext: Ext): Promise<string> {
  const key = `${randomUUID()}.${ext}`;
  if (blobOn()) {
    await blobApi.put(blobPath(key), Buffer.from(bytes), {
      access: "private",
      addRandomSuffix: false,
      contentType: MIME[ext],
    });
  } else {
    await mkdir(dir(), { recursive: true });
    await writeFile(diskPath(key), bytes, { flag: "wx" });
  }
  return key;
}

export const mimeOf = (key: string) => MIME[checked(key).split(".").pop() as Ext];

/** Disk: the bytes. Blob: a stream straight from the store. */
export async function readFile(key: string): Promise<Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array>> {
  if (!blobOn()) return new Uint8Array(await read(diskPath(key)));
  const r = await blobApi.get(blobPath(key), { access: "private" });
  if (r?.statusCode !== 200) throw new Error("receipt not found in storage");
  return r.stream;
}

/** Missing files are ignored (delete is idempotent). */
export async function deleteFile(key: string): Promise<void> {
  if (blobOn()) await blobApi.del(blobPath(key));
  else await rm(diskPath(key), { force: true });
}

/**
 * After a failed write: delete the new file only if no row points at it. A COMMIT can land just before the
 * connection drops, so the error alone doesn't mean it's unused; when we can't tell, an orphan is the safe side.
 */
export async function dropUnused(db: Pick<Db, "query">, key: string, usedSql: string): Promise<void> {
  try {
    if ((await db.query(usedSql, [key])).rows.length) return;
    await deleteFile(key);
  } catch (e) {
    console.error("upload cleanup skipped", e);
  }
}
