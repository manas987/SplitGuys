import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deleteFile, readFile, saveFile } from "./storage";

let dir: string;
const prev = process.env.RECEIPTS_DIR;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "sw-storage-"));
  process.env.RECEIPTS_DIR = join(dir, "nested");
});
afterAll(() => {
  process.env.RECEIPTS_DIR = prev;
  rmSync(dir, { recursive: true, force: true });
});

test("save → server-generated key, read back, delete (idempotent)", async () => {
  const key = await saveFile(new Uint8Array([1, 2, 3]), "jpg");
  expect(key).toMatch(/^[0-9a-f-]{36}\.jpg$/);
  expect([...(await readFile(key))]).toEqual([1, 2, 3]);
  await deleteFile(key);
  await deleteFile(key);
  expect(readFile(key)).rejects.toThrow();
});

test("keys that aren't server-shaped are refused (no path traversal)", async () => {
  expect(readFile("../../etc/passwd")).rejects.toThrow("invalid storage key");
  expect(deleteFile("a/b.jpg")).rejects.toThrow("invalid storage key");
});
