export type Minor = bigint;
export type Share = { userId: string; paidMinor: Minor; owedMinor: Minor };
export type Debt = { fromUserId: string; toUserId: string; currencyCode: string; amountMinor: Minor };
export type Money = { currencyCode: string; amountMinor: Minor };

export type SplitInput =
  | { type: "equal"; userIds: string[] }
  | { type: "exact"; entries: { userId: string; amountMinor: Minor }[] }
  | { type: "percent"; entries: { userId: string; basisPoints: number }[] }
  | { type: "shares"; entries: { userId: string; shares: number }[] }
  | { type: "adjustment"; entries: { userId: string; adjustmentMinor: Minor }[] };

export type SplitType = SplitInput["type"];

export type ExpenseCalcInput = {
  amountMinor: Minor;
  payers: { userId: string; amountMinor: Minor }[];
  split: SplitInput;
};
