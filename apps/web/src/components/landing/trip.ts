// The one sample trip the landing page tells a story about. The receipt pile and the ledger both read
// from here, so the bill's lines, the payment screenshot and the ledger rows can never disagree.
export const ME = "you";
export const PEOPLE = [["you", "You"], ["priya", "Priya"], ["rahul", "Rahul"], ["kabir", "Kabir"]] as const;
export const nameOf = (id: string) => PEOPLE.find(([p]) => p === id)![1];

/** Rahul's dinner bill, line by line (minor units). The dinner expense is their sum. */
export const BILL: readonly [string, bigint][] = [
  ["Calamari rava fry", 64_000n],
  ["Prawn curry rice", 78_000n],
  ["Fish thali x2", 90_000n],
  ["Feni & soda", 48_000n],
];
const billTotal = BILL.reduce((s, [, v]) => s + v, 0n);

export const TRIP = {
  name: "Goa trip",
  place: "Vagator, Goa",
  dinner: { what: "Dinner at Thalassa", by: "rahul", total: billTotal, date: "2026-12-06" },
  scuba: { what: "Scuba dive", by: "priya", total: 600_000n, date: "2026-12-05", payee: "Grande Island Divers" },
  villa: { what: "Beach villa", by: ME, total: 1_200_000n, date: "2026-12-04", nights: 3 },
} as const;
