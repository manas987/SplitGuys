export type SplitErrorCode =
  | "NO_PAYERS"
  | "NO_PARTICIPANTS"
  | "DUPLICATE_USER"
  | "NEGATIVE_AMOUNT"
  | "PAYERS_SUM_MISMATCH"
  | "EXACT_SUM_MISMATCH"
  | "PERCENT_NOT_100"
  | "ZERO_SHARES"
  | "ADJUSTMENT_EXCEEDS_TOTAL"
  | "AMOUNT_OUT_OF_RANGE";

export class SplitError extends Error {
  override name = "SplitError";
  constructor(
    readonly code: SplitErrorCode,
    message: string = code,
  ) {
    super(message);
  }
}

export const MAX_AMOUNT_MINOR = 100_000_000_000n;
/** Most people in one group, expense or import (D5, 2026-12-23). */
export const MAX_PEOPLE = 200;
