import { expect, test } from "bun:test";
import { searchPending } from "./pending.ts";

test("hunt #35: searching keeps unsaved rows that match, drops the ones that don't", () => {
  const rows = [
    { id: "1", description: "Dinner", details: null },
    { id: "2", description: "Taxi", details: null, pendingKey: 7 },
    { id: "3", description: "Hotel", details: "dinner included", pendingKey: 8 },
  ];
  expect(searchPending(rows, "DINNER").map((r) => r.id)).toEqual(["1", "3"]); // saved rows: the server matched them
  expect(searchPending(rows, "")).toBe(rows);
});
