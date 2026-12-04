import { expect, test } from "bun:test";
import { GET } from "@/app/api/health/route";
import { call } from "../../test/http";

test("GET /health → 200 {ok:true} without auth", async () => {
  const r = await call(GET);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
});
