import { expect, test } from "bun:test";
import { buildExpense, initialForm, type SplitForm } from "./splitForm";
import { dateChipLabel, isPayerError, setMode, splitPreview, suggestCategory, toggleMultiPayer } from "./composer";

const [A, B, C] = ["a", "b", "c"];
const base = (over: Partial<SplitForm> = {}): SplitForm => ({
  ...initialForm({ meId: A, participantIds: [A, B, C], currencyCode: "USD", groupId: null, today: "2026-12-11" }),
  description: "Dinner",
  amount: "30.00",
  ...over,
});

test("multi-payer: switching on prefills the current payer with the full amount (audit #45)", () => {
  const f = toggleMultiPayer(base({ payerIds: [B] }), [A, B, C], A);
  expect(f.payerIds).toEqual([A, B, C]);
  expect(f.payerAmounts).toEqual({ [B]: "30.00" });
  const r = buildExpense(f);
  expect(r.ok).toBe(true);
});

test("multi-payer: switching off returns to a single payer (the one who paid most, else me)", () => {
  const multi = base({ payerIds: [A, B, C], payerAmounts: { [A]: "5.00", [C]: "25.00" } });
  expect(toggleMultiPayer(multi, [A, B, C], A)).toMatchObject({ payerIds: [C], payerAmounts: {} });
  expect(toggleMultiPayer(base({ payerIds: [A, B], payerAmounts: {} }), [A, B], A).payerIds).toEqual([A]);
});

test("split preview ignores payer problems, so rows never go blank while payers are being typed", () => {
  const f = base({ payerIds: [A, B, C], payerAmounts: {} });
  expect(buildExpense(f).ok).toBe(false);
  const shares = splitPreview(f);
  expect(shares?.map((s) => s.owedMinor)).toEqual([1000n, 1000n, 1000n]);
  expect(splitPreview(base({ amount: "" }))).toBeNull();
});

test("payer errors are routed to the payer section", () => {
  expect(isPayerError("PAYERS_SUM_MISMATCH")).toBe(true);
  expect(isPayerError("NO_PAYERS")).toBe(true);
  expect(isPayerError("EXACT_SUM_MISMATCH")).toBe(false);
});

test("exact/percent/shares include every member (0 excludes); equal/adjustment keep the selection (audit #47)", () => {
  const f = base({ participantIds: [A] });
  expect(setMode(f, "exact", [A, B, C])).toMatchObject({ mode: "exact", participantIds: [A, B, C], values: {} });
  expect(setMode(f, "shares", [A, B, C]).participantIds).toEqual([A, B, C]);
  expect(setMode(f, "adjustment", [A, B, C]).participantIds).toEqual([A]);
  expect(setMode(f, "equal", [A, B, C]).participantIds).toEqual([A]);
});

test("suggestCategory maps description keywords to a category (audit #12)", () => {
  expect(suggestCategory("Taxi to airport")).toBe("taxi");
  expect(suggestCategory("dinner at Thalassa")).toBe("dining_out");
  expect(suggestCategory("Hotel")).toBe("hotel");
  expect(suggestCategory("Electricity bill")).toBe("electricity");
  expect(suggestCategory("Something odd")).toBeNull();
});

test("dateChipLabel: Today / Yesterday / '11 Dec', no locale-ambiguous numbers (audit #49)", () => {
  expect(dateChipLabel("2026-12-11", "2026-12-11")).toBe("Today");
  expect(dateChipLabel("2026-12-10", "2026-12-11")).toBe("Yesterday");
  expect(dateChipLabel("2026-11-30", "2026-12-11")).toBe("30 Nov");
  expect(dateChipLabel("2025-01-01", "2026-12-11")).toBe("1 Jan 2025");
  expect(dateChipLabel("2026-12-31", "2027-01-01")).toBe("Yesterday");
});
