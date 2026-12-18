import { expect, test } from "bun:test";
import { peopleFor } from "./usePeople";

const u = (id: string) => ({ id, name: id.toUpperCase(), email: `${id}@x.io`, status: "active" as const });
const me = u("me");

test("editing keeps people on the expense who aren't my friends (or have left the group)", () => {
  expect(peopleFor(me, { groupId: null, friendIds: ["f", "x"] }, [u("f")], undefined, [me, u("f"), u("x")]).map((p) => p.id)).toEqual(["me", "f", "x"]);
  expect(peopleFor(me, { groupId: "g", friendIds: [] }, [], [me, u("f")], [me, u("gone")]).map((p) => p.id)).toEqual(["me", "f", "gone"]);
});

test("a new expense: me + chosen friends, or the group's members", () => {
  expect(peopleFor(me, { groupId: null, friendIds: ["f"] }, [u("f"), u("g")], undefined, []).map((p) => p.id)).toEqual(["me", "f"]);
  expect(peopleFor(me, { groupId: "g", friendIds: [] }, [], [me, u("f")], []).map((p) => p.id)).toEqual(["me", "f"]);
});

test("editing: removing someone from 'With you and' drops them (U-04)", () => {
  expect(peopleFor(me, { groupId: null, friendIds: ["x"] }, [u("f")], undefined, [me, u("f"), u("x")]).map((p) => p.id)).toEqual(["me", "x"]);
});
