# Money and splits

> How amounts are parsed, split, summed into balances and debts, and converted for display. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `packages/core/src/money.ts` | `toMinor`, `parseMoney` (incl. calculator), `toDecimalString`, `formatMoney` |
| `packages/core/src/currencies.ts` | 30 currencies with symbol and decimals (JPY/KRW 0, KWD/BHD 3) |
| `packages/core/src/errors.ts` | `SplitError` + codes, `MAX_AMOUNT_MINOR = 100_000_000_000n` |
| `packages/core/src/allocate.ts` | largest-remainder `allocate`, `byId` comparator |
| `packages/core/src/splits.ts` | `splitEqual/Exact/Percent/Shares/Adjustment`, `computeShares`, `paymentShares` |
| `packages/core/src/debts.ts` | `netOf`, `expenseDebts`, `simplifyDebts`, `pairwiseDebts` |
| `packages/core/src/balances.ts` | `netByCurrency`, `friendBalances`, `groupBalances`, `totals` |
| `packages/core/src/fx.ts` | display-only `convertMinor`, `sumIn`, `combineTotals` |
| `packages/validator/src/common.ts` | wire money: `MinorString`, `AmountMinor`, `SignedMinorString` |
| `apps/web/src/server/http/json.ts` | `stringify` turns any bigint into a decimal string |
| `apps/web/src/server/features/shared/ledger.ts` | `loadLedger` (DB → `BalanceExpense[]`), `money`, `debt` wire mappers |

## How it works
### Representation
- In code: `bigint` minor units (`Minor`). On the wire: canonical decimal-integer strings, `^(0|[1-9]\d{0,11})$` (`validator/src/common.ts:7`), parsed to bigint by zod. In SQL: `bigint`. Response `*Minor` fields are strings.
- `json()` serialises bigint as string so a forgotten conversion can't throw (`server/http/json.ts:2`).

### Typing an amount: `parseMoney(input, code)` (`money.ts:12`)
Input is trimmed first.
1. If the input contains any of `- + * / x × ÷ ( )`, it is evaluated by `calc()`: a recursive-descent parser over exact fractions `[numerator, denominator]` in bigint. `x`/`×` → `*`, `÷` → `/`. Division by zero, leftover tokens or a negative result → `Error("Invalid amount")`. The result is rounded half-up once at the end: `(n·10^dec·2 + d) / (2d)`.
2. Otherwise `^\d*(\.\d*)?$` (at least one digit, so ".5" and "5." work) with at most the currency's decimals, padded to minor units.
3. Both paths: `> MAX_AMOUNT_MINOR` → `SplitError("AMOUNT_OUT_OF_RANGE")`. Zero is allowed here (validators reject it later).

`formatMoney(minor, code, {signed})` → `"-$1,234.50"`; `toDecimalString` → `"1234.50"`.

### Splitting: `computeShares({amountMinor, payers, split})` (`splits.ts:59`)
1. Amount must be `1..MAX`; payer ids unique, non-negative, at least one > 0, Σpayers = amount (`PAYERS_SUM_MISMATCH`).
2. Owed per split type (ids unique, ≥1 participant):
   - `equal {userIds}` → `allocate` weight 1 each.
   - `exact {entries[amountMinor]}` → as given; Σ must equal amount (`EXACT_SUM_MISMATCH`).
   - `percent {entries[basisPoints]}` → Σ must be 10000 (`PERCENT_NOT_100`); allocate by basis points.
   - `shares {entries[shares]}` → allocate by share counts (all zero → `ZERO_SHARES`).
   - `adjustment {entries[adjustmentMinor]}` → `rest = amount − Σadjustments` (< 0 → `ADJUSTMENT_EXCEEDS_TOTAL`), split `rest` equally, add each adjustment; a negative result → `NEGATIVE_AMOUNT`.
3. Returns one `Share {userId, paidMinor, owedMinor}` per involved user, sorted by userId, zero rows dropped. Σpaid = Σowed = amount.
4. `paymentShares(from, to, amount)` → payer paid, receiver "owed" (so the receiver's net goes down).

### Remainders: `allocate(total, weights)` (`allocate.ts:7`)
Each gets `floor(total·w/W)`; the leftover cents go one each to the largest remainders, ties to the lowest userId (string compare). Deterministic, so web, mobile and server agree.

### Balances (`balances.ts`)
- `netOf(shares)`: paid − owed per user, zeros dropped.
- `netByCurrency(expenses)`: currency → user → net. Never mixes currencies.
- `friendBalances(expenses, me)`: for each expense, `expenseDebts` (who owes whom inside that expense), then `pairwiseDebts`, then my side per friend and currency (+ = they owe me). Used for `/friends`, `/balances`, and the zero-balance checks.
- `groupBalances(expenses, memberIds, simplify)`: member nets per currency (ex-members with a balance stay listed); `originalDebts` = pairwise sum of each expense's debts; `simplifiedDebts` = `simplifyDebts` per currency when `simplify` is true, else the original debts.
- `totals(friendBalances)`: per currency `owedToMeMinor`, `iOweMinor`, `netMinor`.

### Debt simplification (`debts.ts:20` `settle`)
Greedy min-cash-flow per currency: repeatedly match the largest creditor with the largest debtor (ties → lowest id), transfer the smaller amount. Throws if nets don't sum to 0. `ponytail:` O(n²) per transfer, fine for groups ≤ 50.

### FX display conversion (`fx.ts`)
- Rates come from `GET /api/fx` (server fetches `open.er-api.com/v6/latest/USD`, 12 h in-memory cache; see [../server/features/Fx.md](../server/features/Fx.md)).
- `convertMinor(minor, from, to, rates)` uses floats (`Math.round`) and returns null for unknown rates/currencies. `ponytail:` floats acceptable because results are shown with "≈" and never stored or settled.
- `combineTotals(totals, to, rates)` → one ≈ row when there are 2+ currencies and every rate is known, else null (callers show the per-currency rows). Used by web `BalanceHero` and mobile `HomeScreen`. `summarizeSpending` uses `convertMinor` for the spending page.

## Rules and invariants
- Money never goes through `Number`/floats except FX display. Enforced by type (`Minor = bigint`) and wire regexes.
- Σpaid = Σowed = amount is checked in `computeShares` and again by the DB deferred trigger ([data-model.md](data-model.md)).
- Balances are per currency; nothing is auto-converted (`Balances/balancesService.ts:9`).
- Balance queries ignore soft-deleted expenses and expenses in soft-deleted groups (`shared/ledger.ts:36`).
- `SplitError` maps to HTTP 422 `SPLIT_INVALID` with `details.reason` = the code (`server/http/errors.ts`).
- `split_input` stores the raw request (money as strings) so editors can reopen the exact split.

## Tests
`packages/core/src/money.test.ts` (parse, calculator, rounding, format), `allocate.test.ts`, `splits.test.ts` (each split type + property tests with `prng.ts`), `debts.test.ts`, `balances.test.ts`, `fx.test.ts`, `currencies.test.ts`. Run `bun test` in `packages/core`.

## Gotchas
- Friend balances are computed per expense then summed, so they can differ from a simplified group's debt list (by design).
- New expenses have one payer. Old or imported multi-payer rows keep the greedy largest-first match for who owes which payer (nets are exact).
- The calculator path rounds (e.g. "100/3", "10.005+0"); the plain path rejects extra decimals ("10.005"). Intentional: maths results need rounding.
- The expense form logic is shared in core `expenseForm.ts`; amount typing in core `settle.ts` `sanitizeAmountInput`. Settling is capped at what's owed (`settleAmount`).

## Known issues
None.
