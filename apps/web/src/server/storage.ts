// Local-disk receipt storage under RECEIPTS_DIR. Keys are server-generated, never user input.
import { randomUUID } from "node:crypto";
import { mkdir, readFile as read, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "./env";

const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

const dir = () => resolve(env().RECEIPTS_DIR);

function pathOf(key: string): string {
  if (!KEY.test(key)) throw new Error("invalid storage key");
  return join(dir(), key);
}

export async function saveFile(bytes: Uint8Array, ext: "jpg" | "png" | "webp"): Promise<string> {
  const key = `${randomUUID()}.${ext}`;
  await mkdir(dir(), { recursive: true });
  await writeFile(pathOf(key), bytes, { flag: "wx" });
  return key;
}

export async function readFile(key: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await read(pathOf(key)));
}

/** Missing files are ignored (delete is idempotent). */
export async function deleteFile(key: string): Promise<void> {
  await rm(pathOf(key), { force: true });
}
