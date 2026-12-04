import { expect, test } from "bun:test";
import { decodeCursor, encodeCursor, toPage } from "./pagination";
import { HttpError } from "./errors";

const ID = "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b";

test("cursor round-trips and is base64url", () => {
  const c = encodeCursor("2026-12-11", ID);
  expect(c).toMatch(/^[A-Za-z0-9_-]+$/);
  expect(decodeCursor(c)).toEqual({ sortKey: "2026-12-11", id: ID });
  for (const ts of ["2026-12-11 10:00:00.123456+00", "2026-12-11 23:59:59-05:30", "2026-12-11T10:00:00Z"])
    expect(decodeCursor(encodeCursor(ts, ID))).toEqual({ sortKey: ts, id: ID });
});

test("bad cursors → 400 VALIDATION_ERROR", () => {
  const bad = [
    "!!!",
    Buffer.from("no-separator").toString("base64url"),
    Buffer.from(`2026-12-11|not-a-uuid`).toString("base64url"),
    Buffer.from(`garbage|${ID}`).toString("base64url"),
    ...["2026-12-01 25:61:61", "2026-12-01T10:00:00+99", "0000-01-01", "2026-02-30", "2026-12-01 10:00:00+05:75"].map(
      (k) => encodeCursor(k, ID),
    ),
  ];
  for (const c of bad) {
    try {
      decodeCursor(c);
      throw new Error(`accepted ${c}`);
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError);
      expect((e as HttpError).status).toBe(400);
    }
  }
});

test("toPage: rows fetched with limit+1 → items + nextCursor from last item", () => {
  const rows = [1, 2, 3].map((n) => ({ id: ID, date: `2026-12-0${n}` }));
  const key = (r: { date: string }) => r.date;
  const p = toPage(rows, 2, key);
  expect(p.items).toHaveLength(2);
  expect(decodeCursor(p.nextCursor!).sortKey).toBe("2026-12-02");
  expect(toPage(rows, 3, key).nextCursor).toBeNull();
});
