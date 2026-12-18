import { describe, expect, test } from "bun:test";
import {
  activityEffect, activityText, avatarTint, balanceTone, dayLabel, initials, monthLabel, relativeTime, safeNext, sortBalances,
  amountTyped, monthGrid,
} from "./format";

test("balanceTone: sign → tone + words", () => {
  expect(balanceTone("1500")).toEqual({ tone: "owed", word: "you are owed" });
  expect(balanceTone("-1")).toEqual({ tone: "owe", word: "you owe" });
  expect(balanceTone("0")).toEqual({ tone: "settled", word: "settled up" });
});

test("sortBalances orders by largest magnitude first, never comparing across floats", () => {
  const rows = [{ amountMinor: "-50" }, { amountMinor: "300" }, { amountMinor: "-1000" }];
  expect(sortBalances(rows, (r) => r.amountMinor).map((r) => r.amountMinor)).toEqual(["-1000", "300", "-50"]);
});

test("initials + deterministic avatar tint", () => {
  expect(initials("Alice Smith")).toBe("AS");
  expect(initials("bob")).toBe("B");
  expect(initials("  ")).toBe("?");
  expect(avatarTint("u1")).toBe(avatarTint("u1"));
  expect(avatarTint("u1")).toMatch(/^#/);
});

describe("dates", () => {
  const now = new Date("2026-12-11T12:00:00");
  test("dayLabel: TODAY / YESTERDAY / day month", () => {
    expect(dayLabel("2026-12-11T09:00:00", now)).toBe("Today");
    expect(dayLabel("2026-12-10T23:00:00", now)).toBe("Yesterday");
    expect(dayLabel("2026-12-08T10:00:00", now)).toBe("8 Dec");
  });
  test("monthLabel for YYYY-MM-DD", () => {
    expect(monthLabel("2026-12-01")).toBe("December 2026");
  });
  test("relativeTime", () => {
    expect(relativeTime("2026-12-11T10:00:00", now)).toBe("2h");
    expect(relativeTime("2026-12-11T11:59:30", now)).toBe("now");
    expect(relativeTime("2026-12-09T12:00:00", now)).toBe("2d");
  });
});

describe("safeNext (no open redirect)", () => {
  test("accepts same-site paths only", () => {
    expect(safeNext("/groups/1")).toBe("/groups/1");
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
});

describe("activityText", () => {
  const actor = { id: "u2", name: "Priya", email: "", status: "active" as const };
  test("expense in group", () => {
    expect(activityText({ type: "expense_created", actor, payload: { description: "Dinner", groupName: "Goa" } }, "me"))
      .toBe("Priya added “Dinner” in Goa");
  });
  test("me as actor, payment, comment, group, friend", () => {
    const me = { ...actor, id: "me" };
    expect(activityText({ type: "payment_created", actor: me, payload: {} }, "me")).toBe("You recorded a payment");
    expect(activityText({ type: "comment_created", actor, payload: { description: "Hotel" } }, "me")).toBe("Priya commented on “Hotel”");
    expect(activityText({ type: "group_created", actor, payload: { name: "Flat" } }, "me")).toBe("Priya created the group Flat");
    expect(activityText({ type: "expense_deleted", actor, payload: { description: "X" } }, "me")).toBe("Priya deleted “X”");
    expect(activityText({ type: "friend_added", actor, payload: {} }, "me")).toBe("Priya added a friend");
    expect(activityText({ type: "friend_added", actor: me, payload: { name: "Dave" } }, "me")).toBe("You added Dave as a friend");
  });
  test("group name resolved by the caller when the payload lacks it", () => {
    expect(activityText({ type: "expense_created", actor, payload: { description: "Taxi" } }, "me", "Goa")).toBe("Priya added “Taxi” in Goa");
    expect(activityText({ type: "member_added", actor, payload: { userId: "x" } }, "me", "Goa")).toBe("Priya added someone to Goa");
    expect(activityText({ type: "group_updated", actor, payload: { changes: {} } }, "me", "Goa")).toBe("Priya updated the group Goa");
  });
});

test("activityEffect: payments use paid/received wording, comments show no amount", () => {
  expect(activityEffect("payment_created", "220300")).toEqual({ tone: "owed", word: "You paid " });
  expect(activityEffect("expense_updated", "-300")).toEqual({ tone: "owe", word: "You owe ", after: " more" });
  expect(activityEffect("payment_created", "-220300")).toEqual({ tone: "owe", word: "You received " });
  expect(activityEffect("expense_created", "600000")).toEqual({ tone: "owed", word: "You get back " });
  expect(activityEffect("expense_created", "-1")).toEqual({ tone: "owe", word: "You owe " });
  expect(activityEffect("comment_created", "600000")).toBeNull();
  expect(activityEffect("expense_created", "0")).toBeNull();
});

test("activityText names the added member and quotes the comment", () => {
  const actor = { id: "p", name: "Alice", email: "", status: "active" as const };
  const names = (id: string) => (id === "u2" ? "Erin" : undefined);
  expect(activityText({ type: "member_added", actor, payload: { userId: "u2" } }, "me", "Goa Trip", names)).toBe("Alice added Erin to Goa Trip");
  expect(activityText({ type: "member_added", actor, payload: { userId: "me" } }, "me", "Goa Trip", names)).toBe("Alice added you to Goa Trip");
  expect(activityText({ type: "comment_created", actor, payload: { description: "Hotel", content: "Great place!" } }, "me"))
    .toBe("Alice commented on “Hotel”: “Great place!”");
});

test("amount boxes keep only digits and one dot", () => {
  expect(amountTyped("jj")).toBe("");
  expect(amountTyped("1,2a3.4.5")).toBe("123.45");
  expect(amountTyped(".5")).toBe(".5");
});

test("amount boxes also take maths: + - * / x ( )", () => {
  expect(amountTyped("10+20")).toBe("10+20");
  expect(amountTyped("(1.5 x 2)/3-1a")).toBe("(1.5 x 2)/3-1");
});

test("monthGrid: Monday-first weeks, padded with nulls", () => {
  const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  expect(g[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
  expect(g.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
});

test("activityText: adding yourself (join link) reads as joined", () => {
  const actor = { id: "e", name: "Eve", email: "", status: "active" as const };
  expect(activityText({ type: "member_added", actor, payload: { userId: "e" } }, "me", "Goa")).toBe("Eve joined Goa");
});
