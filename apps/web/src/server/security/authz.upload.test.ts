// Receipt upload hardening (§9 Uploads): size limits before parsing, magic-byte sniffing, server-made keys.
import { describe, expect, test } from "bun:test";
import { pool } from "../db/client";
import { PNG, api, fileForm, world } from "./authzKit";

const MB5 = 4 * 1024 * 1024; // MAX_RECEIPT_BYTES
const upload = async (form: FormData, headers?: Record<string, string>) => {
  const w = await world();
  const r = await api("POST", "expenses/[id]/receipt", { auth: w.A, params: { id: w.e.id }, form, headers });
  return { w, r };
};
const code = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code;

describe("receipt upload", () => {
  test("text file → 415", async () => {
    const { r } = await upload(fileForm("hello world", "notes.txt", "text/plain"));
    expect(r.status).toBe(415);
    expect(await code(r)).toBe("UNSUPPORTED_MEDIA_TYPE");
  });
  test("fake extension + declared image/jpeg on non-image bytes → 415", async () => {
    const { r } = await upload(fileForm("<svg onload=alert(1)>", "evil.jpg", "image/jpeg"));
    expect(r.status).toBe(415);
  });
  test("SVG declared as image/svg+xml → 415", async () => {
    const { r } = await upload(fileForm("<svg xmlns='http://www.w3.org/2000/svg'/>", "a.svg", "image/svg+xml"));
    expect(r.status).toBe(415);
  });
  test("file over 4 MB (Content-Length within slack) → 413", async () => {
    const big = new Uint8Array(MB5 + 1);
    big.set(PNG);
    const { r } = await upload(fileForm(big));
    expect(r.status).toBe(413);
    expect(await code(r)).toBe("PAYLOAD_TOO_LARGE");
  });
  test("declared Content-Length over the cap is rejected before parsing → 413", async () => {
    const { r } = await upload(fileForm(PNG), { "content-length": String(MB5 + 65 * 1024) });
    expect(r.status).toBe(413);
  });
  test("missing Content-Length → 413", async () => {
    const w = await world();
    const r = await api("POST", "expenses/[id]/receipt", { auth: w.A, params: { id: w.e.id }, form: fileForm(PNG), stream: true });
    expect(r.status).toBe(413);
  });
  test("PNG bytes with a traversal filename and wrong type → stored as server-made <uuid>.png, image/png", async () => {
    const { w, r } = await upload(fileForm(PNG, "../../../etc/passwd.txt", "text/plain"));
    expect(r.status).toBe(201);
    const { rows } = await pool().query("SELECT storage_key, mime_type FROM receipts WHERE expense_id = $1", [w.e.id]);
    expect(rows[0].mime_type).toBe("image/png");
    expect(rows[0].storage_key).toMatch(/^[0-9a-f-]{36}\.png$/);
  });
  test("served with stored type, nosniff, inline, private cache", async () => {
    const { w, r } = await upload(fileForm(PNG));
    const { id } = (await r.json()) as { id: string };
    const g = await api("GET", "receipts/[id]", { auth: w.A, params: { id } });
    expect(g.status).toBe(200);
    expect(g.headers.get("content-type")).toBe("image/png");
    expect(g.headers.get("x-content-type-options")).toBe("nosniff");
    expect(g.headers.get("content-disposition") ?? "").toStartWith("inline");
    expect(g.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(new Uint8Array(await g.arrayBuffer())).toEqual(PNG);
  });
});
