import { stripMeta } from "../../security/stripMeta";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DELETE as delRoute, POST as uploadRoute } from "@/app/api/expenses/[id]/receipt/route";
import { GET as getRoute } from "@/app/api/receipts/[id]/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { authed, makeExpense, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { getExpense } from "../Expenses/expensesService";
import { getReceipt, removeReceipt, uploadReceipt } from "./receiptsService";

const JPEG = new Uint8Array(readFileSync(join(import.meta.dir, "../../db/fixtures/receipt.jpg")));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
let dir: string;
const prev = process.env.RECEIPTS_DIR;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "sw-receipts-"));
  process.env.RECEIPTS_DIR = dir;
});
afterAll(() => {
  process.env.RECEIPTS_DIR = prev;
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);

test("upload → stored by magic bytes, replace removes the old file; get serves bytes; remove", async () => {
  const a = await makeUser();
  const e = await makeExpense({ by: a, participants: [a] });
  const r1 = await uploadReceipt(pool(), a.id, e.id, JPEG);
  expect(r1.url).toBe(`/api/receipts/${r1.id}`);
  expect((await getExpense(pool(), a.id, e.id)).receipt).toEqual(r1);
  const r2 = await uploadReceipt(pool(), a.id, e.id, PNG);
  expect(readdirSync(dir)).toHaveLength(1);
  expect(await fail(getReceipt(pool(), a.id, r1.id))).toBe("NOT_FOUND");
  const got = await getReceipt(pool(), a.id, r2.id);
  expect(got.mimeType).toBe("image/png");
  expect([...(await new Response(got.bytes).bytes())]).toEqual([...PNG]);
  await removeReceipt(pool(), a.id, e.id);
  expect(readdirSync(dir)).toHaveLength(0);
  expect((await getExpense(pool(), a.id, e.id)).receipt).toBeNull();
});

test("non-image → 415; stranger → 404 for upload and get", async () => {
  const a = await makeUser();
  const s = await makeUser();
  const e = await makeExpense({ by: a, participants: [a] });
  expect(await fail(uploadReceipt(pool(), a.id, e.id, new TextEncoder().encode("<svg/>")))).toBe("UNSUPPORTED_MEDIA_TYPE");
  expect(await fail(uploadReceipt(pool(), s.id, e.id, JPEG))).toBe("NOT_FOUND");
  const r = await uploadReceipt(pool(), a.id, e.id, JPEG);
  expect(await fail(getReceipt(pool(), s.id, r.id))).toBe("NOT_FOUND");
});

test("routes: multipart upload 201, GET image headers, 413 without/over Content-Length, DELETE 204", async () => {
  const a = await makeUser();
  const e = await makeExpense({ by: a, participants: [a] });
  const as = await authed(a);
  const params = { id: e.id };
  const form = new FormData();
  form.append("file", new File([JPEG], "evil.svg", { type: "image/svg+xml" }));
  const up = await call(uploadRoute, { body: form, params, as });
  expect(up.status).toBe(201);
  const { id } = (await up.json()) as { id: string };
  const img = await call(getRoute, { params: { id }, as });
  expect(img.status).toBe(200);
  expect(img.headers.get("content-type")).toBe("image/jpeg");
  expect(img.headers.get("x-content-type-options")).toBe("nosniff");
  expect(img.headers.get("content-disposition")).toBe("inline");
  expect(img.headers.get("cache-control")).toBe("private, max-age=3600");
  expect(new Uint8Array(await img.arrayBuffer())).toEqual(new Uint8Array(stripMeta(JPEG, "image/jpeg"))); // stored without EXIF (hunt #77)
  const big = await call(uploadRoute, { body: form, params, as, headers: { "content-length": String(6 * 1024 * 1024) } });
  expect(big.status).toBe(413);
  expect(await errCode(big)).toBe("PAYLOAD_TOO_LARGE");
  const noField = new FormData();
  noField.append("other", "x");
  expect((await call(uploadRoute, { body: noField, params, as })).status).toBe(400);
  expect((await call(delRoute, { method: "DELETE", params, as })).status).toBe(204);
  expect((await call(getRoute, { params: { id }, as })).status).toBe(404);
});

test("replace: if deleting the old file fails, the new receipt still works (B-14)", async () => {
  const a = await makeUser();
  const e = await makeExpense({ by: a, participants: [a] });
  await uploadReceipt(pool(), a.id, e.id, JPEG);
  const [old] = readdirSync(dir);
  rmSync(join(dir, old!));
  mkdirSync(join(dir, old!)); // a non-empty directory: rm() without recursive throws
  writeFileSync(join(dir, old!, "x"), "x");
  const r2 = await uploadReceipt(pool(), a.id, e.id, PNG);
  expect((await getReceipt(pool(), a.id, r2.id)).mimeType).toBe("image/png");
});
