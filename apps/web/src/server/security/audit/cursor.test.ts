// §9 Input/Errors: tampered pagination cursors and year-0000 dates pass validation and hit Postgres
// as out-of-range timestamps → 500 (logged as internal errors). Should be 400 VALIDATION_ERROR.
// Fix: http/pagination.ts decodeCursor must fully validate time + offset + year ≥ 1 (e.g. Date.parse the
// whole sortKey and bound the year); validator common.ts IsoDate must reject year 0000.
import { describe, expect, test } from "bun:test";
import { api, expenseBody, world } from "../authzKit";

const ID = "00000000-0000-4000-8000-000000000000";
const cur = (k: string) => Buffer.from(`${k}|${ID}`).toString("base64url");

describe("tampered cursor → 400, never 500", () => {
  for (const key of ["2026-12-01 25:61:61", "2026-12-01T10:00:00+99", "0000-01-01"])
    for (const r of ["activity", "expenses"])
      test(`${r} cursor "${key}"`, async () => {
        const w = await world();
        const res = await api("GET", r, { auth: w.A, query: { cursor: cur(key) } });
        expect(res.status).toBe(400);
      });
});

test("year-0000 date on expense/payment → 400, never 500", async () => {
  const w = await world();
  const e = await api("POST", "expenses", { auth: w.A, body: { ...expenseBody(null, w.a.id, [w.a.id, w.c.id]), date: "0000-01-01" } });
  const p = await api("POST", "payments", {
    auth: w.A,
    body: { groupId: null, fromUserId: w.a.id, toUserId: w.c.id, amountMinor: "1", currencyCode: "USD", date: "0000-01-01" },
  });
  expect([e.status, p.status]).toEqual([400, 400]);
});
