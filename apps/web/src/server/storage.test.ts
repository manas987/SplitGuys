import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blobApi, deleteFile, dropUnused, readFile, saveFile } from "./storage";

const bytesOf = async (b: Awaited<ReturnType<typeof readFile>>) => [...(await new Response(b).bytes())];

describe("disk driver (no BLOB_READ_WRITE_TOKEN)", () => {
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

  test("hunt #79: dropUnused deletes a new file only when no row points at it, and keeps it if it can't tell", async () => {
    const used = await saveFile(new Uint8Array([1]), "jpg");
    const free = await saveFile(new Uint8Array([2]), "jpg");
    const unknown = await saveFile(new Uint8Array([3]), "jpg");
    const db = { query: async (_: string, [k]: string[]) => { if (k === unknown) throw new Error("connection lost"); return { rows: k === used ? [{}] : [] }; } };
    for (const k of [used, free, unknown]) await dropUnused(db as never, k, "SELECT 1 FROM receipts WHERE storage_key = $1");
    expect(await readFile(used)).toBeTruthy();
    expect(await readFile(unknown)).toBeTruthy();
    expect(await readFile(free).catch(() => "gone")).toBe("gone");
  });

  test("save → server-generated key, read back, delete (idempotent)", async () => {
    const key = await saveFile(new Uint8Array([1, 2, 3]), "jpg");
    expect(key).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    expect(await bytesOf(await readFile(key))).toEqual([1, 2, 3]);
    await deleteFile(key);
    await deleteFile(key);
    expect(readFile(key)).rejects.toThrow();
  });

  test("keys that aren't server-shaped are refused (no path traversal)", async () => {
    expect(readFile("../../etc/passwd")).rejects.toThrow("invalid storage key");
    expect(deleteFile("a/b.jpg")).rejects.toThrow("invalid storage key");
  });
});

describe("Vercel Blob driver (BLOB_READ_WRITE_TOKEN set; stubbed client, never the real API)", () => {
  const real = { ...blobApi };
  const store = new Map<string, Uint8Array>();
  const calls: { op: string; path: string; opts?: unknown }[] = [];
  beforeAll(() => {
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test_secret";
    blobApi.put = (async (path: string, body: Uint8Array, opts: unknown) => {
      calls.push({ op: "put", path, opts });
      store.set(path, body);
      return { url: `https://store.private.blob.vercel-storage.com/${path}`, pathname: path };
    }) as unknown as typeof blobApi.put;
    blobApi.get = (async (path: string, opts: unknown) => {
      calls.push({ op: "get", path, opts });
      const b = store.get(path);
      return b ? { statusCode: 200, stream: new Response(b as BodyInit).body } : null;
    }) as unknown as typeof blobApi.get;
    blobApi.del = (async (path: string) => {
      calls.push({ op: "del", path });
      store.delete(path);
    }) as unknown as typeof blobApi.del;
  });
  afterEach(() => (calls.length = 0));
  afterAll(() => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    Object.assign(blobApi, real);
  });

  test("put is private under an unguessable pathname; key is the same uuid shape; read streams; delete removes", async () => {
    const key = await saveFile(new Uint8Array([9, 8, 7]), "png");
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/);
    expect(calls[0]).toEqual({
      op: "put",
      path: `receipts/${key}`,
      opts: { access: "private", addRandomSuffix: false, contentType: "image/png" },
    });
    const body = await readFile(key);
    expect(body).toBeInstanceOf(ReadableStream);
    expect(await bytesOf(body)).toEqual([9, 8, 7]);
    expect(calls[1]).toEqual({ op: "get", path: `receipts/${key}`, opts: { access: "private" } });
    await deleteFile(key);
    expect(calls[2]).toEqual({ op: "del", path: `receipts/${key}` });
    expect(store.size).toBe(0);
  });

  test("missing blob → read rejects; invalid keys never reach the API", async () => {
    expect(readFile("00000000-0000-4000-8000-000000000000.jpg")).rejects.toThrow("receipt not found in storage");
    expect(readFile("../x.jpg")).rejects.toThrow("invalid storage key");
    expect(deleteFile("a/b.jpg")).rejects.toThrow("invalid storage key");
    expect(calls.filter((c) => c.path.includes(".."))).toEqual([]);
  });
});
