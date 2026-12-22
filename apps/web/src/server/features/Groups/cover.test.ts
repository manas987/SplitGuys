import { stripMeta } from "../../security/stripMeta";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DELETE as delRoute, GET as getRoute, POST as uploadRoute } from "@/app/api/groups/[id]/cover/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { authed, makeGroup, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call } from "../../test/http";
import { listGroups } from "./groupsService";
import { getCover, removeCover, uploadCover } from "./coverService";
import { groupDetail } from "./groupView";

const JPEG = new Uint8Array(readFileSync(join(import.meta.dir, "../../db/fixtures/receipt.jpg")));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
let dir: string;
const prev = process.env.RECEIPTS_DIR;
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "sw-covers-")); process.env.RECEIPTS_DIR = dir; });
afterAll(() => { process.env.RECEIPTS_DIR = prev; rmSync(dir, { recursive: true, force: true }); });
beforeEach(async () => { await resetDb(); await resetRateLimits(); });
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);

test("cover: any member uploads; url changes on replace and the old file goes; others see it; remove clears it", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  expect((await groupDetail(pool(), g.id, a.id)).coverUrl).toBeNull();
  const d1 = await uploadCover(pool(), b.id, g.id, JPEG);
  expect(d1.coverUrl).toMatch(new RegExp(`^/api/groups/${g.id}/cover\\?v=[0-9a-f]{8}$`));
  expect((await listGroups(pool(), a.id))[0]!.coverUrl).toBe(d1.coverUrl);
  expect((await getCover(pool(), a.id, g.id)).mimeType).toBe("image/jpeg");
  const d2 = await uploadCover(pool(), a.id, g.id, PNG);
  expect(d2.coverUrl).not.toBe(d1.coverUrl);
  expect(readdirSync(dir)).toHaveLength(1);
  const got = await getCover(pool(), b.id, g.id);
  expect(got.mimeType).toBe("image/png");
  expect([...(await new Response(got.bytes).bytes())]).toEqual([...PNG]);
  const act = await pool().query("SELECT count(*)::int AS n FROM activities WHERE type = 'group_updated' AND group_id = $1", [g.id]);
  expect(act.rows[0].n).toBe(2);
  await removeCover(pool(), a.id, g.id);
  expect((await groupDetail(pool(), g.id, a.id)).coverUrl).toBeNull();
  expect(readdirSync(dir)).toHaveLength(0);
  expect(await fail(getCover(pool(), a.id, g.id))).toBe("NOT_FOUND");
});

test("cover: stranger → 404 (upload, get, remove); non-image → 415; too big → 413", async () => {
  const [a, s] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [await makeUser()]);
  expect(await fail(uploadCover(pool(), s.id, g.id, JPEG))).toBe("NOT_FOUND");
  expect(await fail(uploadCover(pool(), a.id, g.id, new TextEncoder().encode("<svg/>")))).toBe("UNSUPPORTED_MEDIA_TYPE");
  expect(await fail(uploadCover(pool(), a.id, g.id, new Uint8Array(4 * 1024 * 1024 + 1)))).toBe("PAYLOAD_TOO_LARGE");
  await uploadCover(pool(), a.id, g.id, JPEG);
  expect(await fail(getCover(pool(), s.id, g.id))).toBe("NOT_FOUND");
  expect(await fail(removeCover(pool(), s.id, g.id))).toBe("NOT_FOUND");
  expect(readdirSync(dir)).toHaveLength(1);
});

test("cover routes: multipart POST 201 → GroupDetail, GET image headers, DELETE 204", async () => {
  const a = await makeUser();
  const g = await makeGroup(a, [await makeUser()]);
  const as = await authed(a);
  const params = { id: g.id };
  const form = new FormData();
  form.append("file", new File([JPEG], "x.svg", { type: "image/svg+xml" }));
  const up = await call(uploadRoute, { body: form, params, as });
  expect(up.status).toBe(201);
  expect(((await up.json()) as { coverUrl: string }).coverUrl).toContain(`/api/groups/${g.id}/cover`);
  const img = await call(getRoute, { params, as });
  expect(img.headers.get("content-type")).toBe("image/jpeg");
  expect(img.headers.get("x-content-type-options")).toBe("nosniff");
  expect(img.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
  expect(new Uint8Array(await img.arrayBuffer())).toEqual(new Uint8Array(stripMeta(JPEG, "image/jpeg"))); // stored without EXIF (hunt #77)
  expect((await call(delRoute, { method: "DELETE", params, as })).status).toBe(204);
  expect((await call(getRoute, { params, as })).status).toBe(404);
});

test("audit: deleted group → 404 before storing anything; a missing file reads as 404, not 500", async () => {
  const a = await makeUser();
  const g = await makeGroup(a, [await makeUser()]);
  await uploadCover(pool(), a.id, g.id, JPEG);
  for (const f of readdirSync(dir)) rmSync(join(dir, f)); // the file vanished (e.g. a concurrent replace cleaned it up)
  expect(await fail(getCover(pool(), a.id, g.id))).toBe("NOT_FOUND");
  await pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, a.id]);
  expect(await fail(uploadCover(pool(), a.id, g.id, JPEG))).toBe("NOT_FOUND");
  expect(readdirSync(dir)).toHaveLength(0);
});

test("audit: a stranger's upload is refused before the body is read", async () => {
  const [a, s] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [await makeUser()]);
  // Garbage body with a huge Content-Length: a stranger must get 404, not 413.
  const r = await call(uploadRoute, { body: new FormData(), params: { id: g.id }, as: await authed(s), headers: { "content-length": String(50 * 1024 * 1024) } });
  expect(r.status).toBe(404);
});
