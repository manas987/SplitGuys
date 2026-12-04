import { beforeEach, expect, test } from "bun:test";
import { PATCH } from "@/app/api/me/route";
import { pool } from "../../db/client";
import { authed, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { getMe, updateMe } from "./meService";

beforeEach(resetDb);

test("getMe / updateMe", async () => {
  const u = await makeUser({ name: "Ann" });
  expect(await getMe(pool(), u.id)).toMatchObject({ id: u.id, name: "Ann", defaultCurrency: "USD" });
  const out = await updateMe(pool(), u.id, { defaultCurrency: "INR" });
  expect(out).toMatchObject({ name: "Ann", defaultCurrency: "INR" });
  expect(await updateMe(pool(), u.id, { name: "Annie" })).toMatchObject({ name: "Annie", defaultCurrency: "INR" });
});

test("PATCH /me validates and updates", async () => {
  const u = await makeUser();
  const as = await authed(u);
  const bad = await call(PATCH, { method: "PATCH", body: { defaultCurrency: "XXX" }, as });
  expect(bad.status).toBe(400);
  const ok = await call(PATCH, { method: "PATCH", body: { name: "New" }, as });
  expect(ok.status).toBe(200);
  expect(((await ok.json()) as { name: string }).name).toBe("New");
});
