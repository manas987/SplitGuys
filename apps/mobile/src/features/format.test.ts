import { expect, test } from "bun:test";
import type { Activity } from "@repo/api-client";
import { activityText, balanceWords, debtText, effectText, groupByMonth, isoDate, nonZero, payerSummary, userMeta } from "./format";

const usd = (amountMinor: string) => ({ currencyCode: "USD", amountMinor });

test("balanceWords follows the sign (+ = owed to me)", () => {
  expect(balanceWords(usd("1250"))).toBe("you are owed $12.50");
  expect(balanceWords(usd("-500"))).toBe("you owe $5.00");
  expect(balanceWords(usd("0"))).toBe("settled up");
});

test("nonZero drops settled currencies", () => {
  expect(nonZero([usd("0"), usd("-1"), { currencyCode: "EUR", amountMinor: "3" }])).toEqual([usd("-1"), { currencyCode: "EUR", amountMinor: "3" }]);
});

test("debtText names you as You/you", () => {
  const names = (id: string) => ({ a: "Ana", b: "Ben", c: "Cy" })[id] ?? "Someone";
  const d = (fromUserId: string, toUserId: string) => ({ fromUserId, toUserId, currencyCode: "USD", amountMinor: "500" });
  expect(debtText(d("a", "b"), "a", names)).toBe("You owe Ben $5.00");
  expect(debtText(d("b", "a"), "a", names)).toBe("Ben owes you $5.00");
  expect(debtText(d("b", "c"), "a", names)).toBe("Ben owes Cy $5.00");
});

test("activityText", () => {
  const a = (type: Activity["type"], payload: Record<string, unknown>, actorId = "b") =>
    ({ type, payload, actor: { id: actorId, name: "Ben" } }) as Activity;
  expect(activityText(a("expense_created", { description: "Dinner" }), "me")).toBe('Ben added "Dinner"');
  expect(activityText(a("expense_created", { description: "Dinner" }, "me"), "me")).toBe('You added "Dinner"');
  expect(activityText(a("expense_deleted", { description: "Taxi" }), "me")).toBe('Ben deleted "Taxi"');
  expect(activityText(a("payment_created", {}), "me")).toBe("Ben recorded a payment");
  expect(activityText(a("group_created", { name: "Trip" }), "me")).toBe('Ben created the group "Trip"');
  expect(activityText(a("comment_created", { description: "Dinner" }), "me")).toBe('Ben commented on "Dinner"');
  expect(activityText(a("friend_added", {}), "me")).toBe("Ben added a friend");
});

test("effectText", () => {
  const e = (myEffect: ReturnType<typeof usd> | null, type: Activity["type"] = "expense_created") => effectText({ type, myEffect });
  expect(e(usd("700"))).toEqual({ text: "you get back $7.00", tone: "owed" });
  expect(e(usd("-700"))).toEqual({ text: "you owe $7.00", tone: "owe" });
  expect(e(null)).toBeNull();
  expect(e(usd("0"))).toBeNull();
  // Payments: they paid me lowers what I'm owed (-), I paid them raises it (+).
  expect(e(usd("-220300"), "payment_created")).toEqual({ text: "you received $2,203.00", tone: "settled" });
  expect(e(usd("30000"), "payment_created")).toEqual({ text: "you paid $300.00", tone: "settled" });
  // Edits show how much they moved me.
  expect(e(usd("-300"), "expense_updated")).toEqual({ text: "you owe $3.00 more", tone: "owe" });
  expect(e(usd("300"), "expense_updated")).toEqual({ text: "you get back $3.00 more", tone: "owed" });
  // Comments carry no money.
  expect(e(usd("600000"), "comment_created")).toBeNull();
});

test("groupByMonth keeps order and labels months", () => {
  const [r0, r1, r2] = [{ date: "2026-12-05" }, { date: "2026-12-01" }, { date: "2026-11-30" }];
  expect(groupByMonth([r0, r1, r2])).toEqual([
    { title: "December 2026", data: [r0, r1] },
    { title: "November 2026", data: [r2] },
  ]);
});

test("isoDate uses local calendar date", () => {
  expect(isoDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});

test("payerSummary", () => {
  const names = (id: string) => (id === "b" ? "Ben" : "Cy");
  expect(payerSummary("a", "a", names)).toBe("Paid by you");
  expect(payerSummary("b", "a", names)).toBe("Paid by Ben");
  expect(payerSummary("multi", "a", names)).toBe("Paid by multiple people");
});

test("errorMessage", async () => {
  const { ApiError, NetworkError } = await import("@repo/api-client");
  const { errorMessage } = await import("./format");
  expect(errorMessage(new ApiError(400, "INVALID_CODE", "That code is wrong or has expired"))).toBe("That code is wrong or has expired");
  expect(errorMessage(new NetworkError(new Error("x")))).toBe("Can't reach the server. Check your connection.");
  expect(errorMessage(new Error("boom"))).toBe("Something went wrong");
  expect(errorMessage(null)).toBeNull();
});

test("userMeta: deleted users never show their placeholder email; invited are marked", () => {
  expect(userMeta({ email: "a@x.io", status: "active" })).toBe("a@x.io");
  expect(userMeta({ email: "a@x.io", status: "invited" })).toBe("a@x.io · invited");
  expect(userMeta({ email: "deleted+u1@invalid", status: "deleted" })).toBe("Account deleted");
});

test("someone adding themselves (join link) reads as joined", () => {
  const actor = { id: "e", name: "Eve", email: "", status: "active" as const };
  expect(activityText({ type: "member_added", actor, payload: { userId: "e" } } as never, "me")).toBe("Eve joined the group");
});
