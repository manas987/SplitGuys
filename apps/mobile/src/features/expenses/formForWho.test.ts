import { expect, test } from "bun:test";
import { formForWho } from "./formForWho";

const expense = {
  groupId: "g1", description: "Dinner", amountMinor: "1000", currencyCode: "USD", date: "2026-12-01",
  category: "general", details: null, updatedAt: "2026-12-01T00:00:00Z", splitInput: null,
  shares: [{ userId: "me", paidMinor: "1000", owedMinor: "500" }, { userId: "bob", paidMinor: "0", owedMinor: "500" }],
};
const base = { me: "me", expense, firstKey: "g1|", defaultCurrency: "USD" };

test("G1 → G2 → G1 restores the expense's own group and people", () => {
  const a = formForWho(null, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] });
  expect(a.builtFor).toBe("g1|");
  const b = formForWho(a, { ...base, key: "g2|", groupId: "g2", people: ["me", "zed"] });
  expect(b.form.groupId).toBe("g2");
  const c = formForWho(b, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] });
  expect(c.form.groupId).toBe("g1");
  expect(c.form.included.sort()).toEqual(["bob", "me"]);
  expect(c.base?.groupId).toBe("g1"); // the dirty check compares against the original again
});

test("same key again (refetch) keeps the form as typed", () => {
  const a = formForWho(null, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] });
  const typed = { ...a, form: { ...a.form, description: "Lunch" } };
  expect(formForWho(typed, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] }).form.description).toBe("Lunch");
});

test("changing who keeps what was typed", () => {
  const a = formForWho(null, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] });
  const typed = { ...a, form: { ...a.form, description: "Lunch" } };
  const b = formForWho(typed, { ...base, key: "g2|", groupId: "g2", people: ["me", "zed"] });
  expect(b.form.description).toBe("Lunch");
  expect(formForWho(b, { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] }).form.description).toBe("Lunch");
});

test("hunt #19: a newer version of the expense rebuilds an untouched form; a touched one is kept", () => {
  const who = { ...base, key: "g1|", groupId: "g1", people: ["me", "bob"] };
  const a = formForWho(null, who);
  const newer = { ...expense, description: "Dinner (edited)", updatedAt: "2026-12-02T00:00:00Z" };
  const b = formForWho(a, { ...who, expense: newer });
  expect(b.form).toMatchObject({ description: "Dinner (edited)", baseUpdatedAt: "2026-12-02T00:00:00Z" });
  const typed = { ...a, form: { ...a.form, description: "Lunch" } };
  expect(formForWho(typed, { ...who, expense: newer }).form.description).toBe("Lunch"); // the server's 409 explains
});

test("hunt #9: moving a typed amount to another group keeps its currency (500 INR must not become 500 USD)", () => {
  const a = formForWho(null, { ...base, expense: { ...expense, currencyCode: "INR" }, key: "g1|", groupId: "g1", people: ["me", "bob"] });
  const b = formForWho(a, { ...base, key: "g2|", groupId: "g2", people: ["me", "zed"], defaultCurrency: "USD" });
  expect(b.form.currencyCode).toBe("INR");
  const blank = formForWho(null, { ...base, expense: undefined, key: "|", groupId: null, people: ["me"] });
  const picked = formForWho(blank, { ...base, expense: undefined, key: "g2|", groupId: "g2", people: ["me", "zed"], defaultCurrency: "EUR" });
  expect(picked.form.currencyCode).toBe("EUR"); // nothing typed yet: the group's currency
});
