import { formatMoney } from "@repo/core";

export type AmountTone = "owed" | "owe" | "settled";

// + = you are owed (green), - = you owe (orange), 0 = settled. Never Number() on money.
export function amountTone(minor: bigint | string): AmountTone {
  const m = BigInt(minor);
  return m > 0n ? "owed" : m < 0n ? "owe" : "settled";
}

// The color carries direction, so the default text is the absolute amount; callers add the words.
export function amountText(minor: bigint | string, currencyCode: string, signed = false): string {
  const m = BigInt(minor);
  return formatMoney(signed || m >= 0n ? m : -m, currencyCode);
}
