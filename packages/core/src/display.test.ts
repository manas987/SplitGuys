import { expect, test } from "bun:test";
import { ACTIVITY_FILTERS, activityEffect, activityMatches, activityText, restorableIds } from "./activity";
import { balanceTone, initials, netLabel, nonZero, payerText, tintIndex, userMeta } from "./display";
import { categoryLabel } from "./categories";

test("initials: first + last word (MW for Mary Jane Watson), one word → one letter, blank → ?", () => {
  expect(initials("Mary Jane Watson")).toBe("MW");
  expect(initials("manas kushwaha")).toBe("MK");
  expect(initials("bob")).toBe("B");
  expect(initials("  ")).toBe("?");
});

test("tintIndex is stable and in range", () => {
  expect(tintIndex("u1", 6)).toBe(tintIndex("u1", 6));
  for (const id of ["a", "u1", "f3b0c9e2-1111-4c2d-9e0a-123456789abc"]) expect(tintIndex(id, 6)).toBeGreaterThanOrEqual(0);
  expect(new Set(["a", "b", "c", "d", "e", "f", "g"].map((id) => tintIndex(id, 6))).size).toBeGreaterThan(1);
});

test("balanceTone + nonZero", () => {
  expect(balanceTone("5")).toEqual({ tone: "owed", word: "you are owed" });
  expect(balanceTone(-5n)).toEqual({ tone: "owe", word: "you owe" });
  expect(balanceTone("0")).toEqual({ tone: "settled", word: "settled up" });
  expect(nonZero([{ amountMinor: "0", currencyCode: "USD" }, { amountMinor: "1", currencyCode: "EUR" }])).toEqual([{ amountMinor: "1", currencyCode: "EUR" }]);
});

test("userMeta: deleted and invited people say so; nobody's email shows", () => {
  expect(userMeta({ status: "deleted" })).toBe("Account deleted");
  expect(userMeta({ status: "invited" })).toBe("Invited");
  expect(userMeta({ status: "active" })).toBe("");
});

test("netLabel: not involved / you’re even / settled / lent / borrowed", () => {
  expect(netLabel(0n, false, false)).toBe("not involved");
  expect(netLabel(0n, false, true)).toBe("you’re even");
  expect(netLabel(500n, true, true)).toBe("settled");
  expect(netLabel(500n, false, true)).toBe("you lent");
  expect(netLabel(-500n, false, true)).toBe("you borrowed");
});

test("categoryLabel names the group for a bare Other; unknown → General", () => {
  expect(categoryLabel("taxi")).toBe("Taxi");
  expect(categoryLabel("transportation_other")).toBe("Transportation · other");
  expect(categoryLabel("nope")).toBe("General");
});

const actor = { id: "u2", name: "Priya" };
const me = { id: "me", name: "Me" };
test("activityText: expense in group, payment, comment, groups, members, friends", () => {
  expect(activityText({ type: "expense_created", actor, payload: { description: "Dinner", groupName: "Goa" } }, "me")).toBe("Priya added “Dinner” in Goa");
  expect(activityText({ type: "payment_created", actor: me, payload: {} }, "me")).toBe("You recorded a payment");
  expect(activityText({ type: "comment_created", actor, payload: { description: "Hotel", content: "thanks!" } }, "me")).toBe("Priya commented on “Hotel”: “thanks!”");
  expect(activityText({ type: "group_created", actor, payload: { name: "Flat" } }, "me")).toBe("Priya created the group Flat");
  expect(activityText({ type: "group_created", actor, payload: { name: "Flat", imported: { expenses: 3, payments: 1 } } }, "me"))
    .toBe("Priya imported Flat from Splitwise · 3 expenses, 1 payment");
  expect(activityText({ type: "group_created", actor, payload: { name: "Flat", imported: { expenses: 1, payments: 0 } } }, "me"))
    .toBe("Priya imported Flat from Splitwise · 1 expense");
  expect(activityText({ type: "group_created", actor, payload: { name: "Flat", imported: { expenses: 0, payments: 0 } } }, "me"))
    .toBe("Priya imported Flat from Splitwise");
  expect(activityText({ type: "expense_deleted", actor, payload: { description: "X" } }, "me")).toBe("Priya deleted “X”");
  expect(activityText({ type: "member_added", actor, payload: { userId: "u2" } }, "me", "Goa")).toBe("Priya joined Goa");
  expect(activityText({ type: "member_added", actor, payload: { userId: "x" } }, "me", "Goa", () => "Ben")).toBe("Priya added Ben to Goa");
  expect(activityText({ type: "member_removed", actor, payload: { userId: "me" } }, "me", "Goa")).toBe("Priya removed you from Goa");
  expect(activityText({ type: "friend_added", actor: me, payload: { name: "Dave" } }, "me")).toBe("You added Dave as a friend");
  expect(activityText({ type: "friend_removed", actor, payload: {} }, "me")).toBe("Priya removed a friend");
  expect(activityText({ type: "group_updated", actor, payload: {} }, "me", "Goa")).toBe("Priya updated the group Goa");
});

test("activityEffect: payments read paid/received, edits say 'more', comments and zero say nothing", () => {
  expect(activityEffect("payment_created", "220300")).toEqual({ tone: "owed", word: "You paid " });
  expect(activityEffect("payment_created", "-1")).toEqual({ tone: "owe", word: "You received " });
  // hunt #11: an edit or delete moves the balance; "You owe $3 more" was false when you're still owed, just less.
  expect(activityEffect("expense_updated", "-300")).toEqual({ tone: "owe", word: "−", after: " to your balance" });
  expect(activityEffect("expense_deleted", "500")).toEqual({ tone: "owed", word: "+", after: " to your balance" });
  expect(activityEffect("expense_created", "300")).toEqual({ tone: "owed", word: "You get back " });
  expect(activityEffect("comment_created", "300")).toBeNull();
  expect(activityEffect("expense_created", "0")).toBeNull();
});

test("restorableIds: only the newest delete of each expense, and only if nothing restored it since (U-11)", () => {
  const a = (id: string, type: string, expenseId: string | null) => ({ id, type, expenseId });
  // newest first, like the feed
  const feed = [a("5", "expense_restored", "e1"), a("4", "expense_deleted", "e2"), a("3", "expense_deleted", "e1"), a("2", "expense_created", "e3"), a("1", "expense_deleted", "e2")];
  expect([...restorableIds(feed)]).toEqual(["4"]);
});

test("activity filters: each chip keeps only its types; all keeps everything", () => {
  const types = ["expense_created", "expense_deleted", "payment_created", "comment_created", "group_created"];
  const kept = (f: keyof typeof ACTIVITY_FILTERS) => types.filter((t) => activityMatches(f, t));
  expect(kept("all")).toEqual(types);
  expect(kept("expenses")).toEqual(["expense_created", "expense_deleted"]);
  expect(kept("payments")).toEqual(["payment_created"]);
  expect(kept("comments")).toEqual(["comment_created"]);
  expect(Object.values(ACTIVITY_FILTERS)).toEqual(["All", "Expenses", "Payments", "Comments"]);
});

test("audit: initials never split an emoji", () => {
  expect(initials("😀 Bob")).toBe("😀B");
});

test("audit: payerText is the same on web and mobile, and says 'you' for me", () => {
  const e = (isPayment: boolean, shares: { userId: string; paidMinor: string; owedMinor: string }[]) =>
    ({ isPayment, shares, users: [{ id: "a", name: "Alice" }, { id: "b", name: "Bob" }] });
  expect(payerText(e(true, [{ userId: "a", paidMinor: "5", owedMinor: "0" }, { userId: "me", paidMinor: "0", owedMinor: "5" }]), "me")).toBe("Alice paid you");
  expect(payerText(e(true, [{ userId: "me", paidMinor: "5", owedMinor: "0" }, { userId: "b", paidMinor: "0", owedMinor: "5" }]), "me")).toBe("You paid Bob");
  expect(payerText(e(false, [{ userId: "a", paidMinor: "5", owedMinor: "2" }, { userId: "b", paidMinor: "5", owedMinor: "8" }]), "me")).toBe("2 people paid");
  expect(payerText(e(false, [{ userId: "x", paidMinor: "5", owedMinor: "5" }]), "me")).toBe("Someone paid");
});
