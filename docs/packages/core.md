# @repo/core

> Pure TypeScript domain logic shared by server, web and mobile: money, splits, balances, debts, FX, spending, categories, Splitwise CSV. No I/O. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `packages/core/src/index.ts` | re-exports every module below (not `prng.ts`) |
| `types.ts`, `errors.ts` | shared types, `SplitError` |
| `currencies.ts`, `money.ts`, `allocate.ts`, `splits.ts` | money and splitting |
| `debts.ts`, `balances.ts` | nets, debts, balances |
| `fx.ts`, `spending.ts` | display conversion, spending analytics |
| `categories.ts` | category tree, keyword guesser, `categoryLabel` |
| `splitwiseCsv.ts` | Splitwise export parser |
| `realtime.ts` | Ably channel naming |
| `dates.ts` | display dates for both apps: `shortDate` "19 Dec", `longDate` "19 Dec 2026", `monthLabel`, `relativeTime` ("5m ago", "Yesterday"), `dayLabel`, `groupByDay`, `monthGrid`, `todayIso`, `MONTHS` |
| `display.ts` | `initials` (first + last word), `tintIndex`, `balanceTone`, `nonZero`, `userMeta`, `netLabel` |
| `activity.ts` | `activityText`, `activityEffect` (one wording for web and mobile) |
| `settle.ts` | `settleAmount`, `sanitizeAmountInput`, `groupSettleDebts`, `mineFirst`, `debtKey`, `selectDebt` (the chosen debt stays that one; `gone` once paid) |
| `prng.ts` | test-only seeded PRNG (mulberry32) |

## How it works
See [../architecture/money-and-splits.md](../architecture/money-and-splits.md) for the money flow. CSV import flow: `parseSplitwiseCsv` → server preview (`checkTotals`) → `swShares` per row at import ([../server/features/Import.md](../server/features/Import.md)).

## API / interface
### Types (`types.ts`, `errors.ts`)
- `Minor` = bigint; `Share {userId, paidMinor, owedMinor}`; `Debt {fromUserId, toUserId, currencyCode, amountMinor}`; `Money {currencyCode, amountMinor}`.
- `SplitInput` (equal / exact / percent / shares / adjustment), `SplitType`, `ExpenseCalcInput {amountMinor, payers, split}`.
- `SplitError(code)`; `SplitErrorCode`: NO_PAYERS, NO_PARTICIPANTS, DUPLICATE_USER, NEGATIVE_AMOUNT, PAYERS_SUM_MISMATCH, EXACT_SUM_MISMATCH, PERCENT_NOT_100, ZERO_SHARES, ADJUSTMENT_EXCEEDS_TOTAL, AMOUNT_OUT_OF_RANGE.
- `MAX_AMOUNT_MINOR = 100_000_000_000n`.

### Settle and amount typing (`settle.ts`)
- `settleAmount(input, owedMinor, code)` → `{ok, minor, rest}` or `{ok:false, error}` ("Enter a valid amount" / "That's more than the ₹X owed"). Partial payments OK; advances refused.
- `formFromExpense` records `baseUpdatedAt` and, for several payers, `kept`: `buildExpenseInput` sends the original payers and split while the money fields are untouched (`hasKeptPayers`). `freshIdOnChange(newId)` gives a create a new id once its fields change.
- `groupSettleDebts(group, me)`: the group's settleable debts (`simplifiedDebts`) involving me, mine first, tagged with `groupId`. `mineFirst(debts, me)` orders any list the same way.
- `sanitizeAmountInput(next, prev, code?)`: keeps a keystroke only if still digits + maths, one dot per number. For 2-decimal currencies `,` is typed as `.`; for 0/3-decimal ones (JPY, KWD) the comma stays and `parseMoney` reads it when the number is complete (before exactly 3 digits = thousands, else decimal), so "1,000" typed key by key is 1000. Used by every amount, split and settle input on web and mobile.
- `minusPending(debts, pending, recorded?)`: debts less the payments still sending, so Settle up can't pay one debt twice offline. Not failed ones, nor ones whose `id` is in `recorded` (the `recordedPaymentIds` of the response the debts came from: already in those balances, so a lost reply isn't counted twice, B-116). `countPending` (same arguments) is how many it took off, for Settle up's "Counting N payments still waiting to sync" note.

### Currencies (`currencies.ts`)
- `CURRENCIES` (30 entries `{code, symbol, decimals}`), `isCurrency(code)`, `getCurrency(code)` (throws on unknown).

### Money (`money.ts`)
- `toMinor(s)` strict integer string → bigint (throws).
- `parseMoney(input, code)` user decimal (0/3-decimal currencies: commas as above) (trimmed; ".5" and "5." ok) or arithmetic (`+ - * / x × ÷ ( )`) → minor, half-up rounding, range-checked.
- `toDecimalString(minor, code)` → `"12.30"`.
- `formatMoney(minor|string, code, {signed?})` → `"$1,234.50"` (`+` prefix when signed and positive).

### Splits (`allocate.ts`, `splits.ts`)
- `byId(a, b)` string comparator used for every deterministic tie-break.
- `allocate(total, [{userId, weight}])` largest remainder; ties → lowest id.
- `splitEqual`, `splitExact`, `splitPercent` (basis points, Σ=10000), `splitShares`, `splitAdjustment` → `Map<userId, owed>`.
- `computeShares(ExpenseCalcInput)` → `Share[]` (validated, sorted, zero rows dropped).
- `paymentShares(from, to, amount)` → two shares.

### Debts and balances (`debts.ts`, `balances.ts`)
- `netOf(shares)` → `Map<userId, paid−owed>`.
- `expenseDebts(shares, code)` / `simplifyDebts(nets, code)` → greedy min-cash-flow `Debt[]` (same algorithm).
- `pairwiseDebts(debts)` → one net debt per unordered pair and currency.
- `BalanceExpense {currencyCode, shares}`.
- `netByCurrency(expenses)` → currency → user → net.
- `friendBalances(expenses, meId)` → friend → `Money[]` (+ = they owe me).
- `groupBalances(expenses, memberIds, simplify)` → `{memberBalances, originalDebts, simplifiedDebts}`. `simplifiedDebts` is the settleable list (below), whatever `simplify` says; `originalDebts` is the raw pairwise view.
- `settleableDebts(expenses, memberIds, simplify)` → the debts a group can settle, per currency: pairwise, except net (simplified) debts when the group simplifies, a pairwise debt involves an ex-member, or everyone is at zero. Used for the group page, friend balances, payment cap, leave/remove and account deletion.
- `debtBalances(debts, me)` → friend → per-currency balance with me; `friendBalances(expenses, me)` is it over pairwise debts.
- `totals(friendBalances)` → per currency `{owedToMeMinor, iOweMinor, netMinor}`.

### FX (`fx.ts`)
- `Rates` = units per 1 base.
- `convertMinor(minor, from, to, rates)` → minor or null (float maths, display only).
- `sumIn(items, to, rates)` → `{minor, missing, mixed}`.
- `combineTotals(totals, to, rates)` → one ≈ totals row or null.
- `groupTotalsLine(totals, to, rates?)` → `{spent, mine}` strings for the group page: exact for one currency, `≈` in `to` for several, `A + B` when a rate is missing; null for no expenses.

### Spending (`spending.ts`)
- `SpendRow`, `SpendFilter {from?, to?, groupIds?, categories?}`, `Period` (`month | lastMonth | 3months | year | all`).
- `periodRange(period, todayIso)` → inclusive `{from?, to?}`.
- `summarizeSpending(rows, filter, toCurrency, rates)` → `{total, count, missing, converted, byCategory, byGroup, byMonth (gap-filled), top (5)}`. `converted`: some kept row was in another currency (drives "≈").
- `PERIOD_LABELS`, `NON_GROUP`, `spendingFilter(period, group, category, today)`: the UI's choices → `SpendFilter` (web and mobile share them).
- `payerText(expense, me)` (`display.ts`): "You paid" / "Alice paid" / "2 people paid" / "Alice paid you" for rows on web and mobile.

### Categories (`categories.ts`)
- `Category {id, label, group}`; `CATEGORIES` (7 groups, `general` under Uncategorized); `isCategory(id)`.
- `suggestCategory(description)` keyword regex → id or null (`ponytail:` keyword table).

### Splitwise CSV (`splitwiseCsv.ts`)
- `SwRow`, `SwFile {people, rows, skipped, totals}`.
- `parseSplitwiseCsv(text)` → `SwFile`; throws when the header isn't `Date, Description, Category, Cost, Currency, <people…>` (≥2 people), or with more than `MAX_PEOPLE` (200) people. Cells over 40 chars are unreadable amounts. Dates before 1900 are skipped. Per-row skips: unsupported currency, unreadable amount, missing date/cost, all-zero nets, nets not summing to 0. "Total balance" rows with no cost go to `totals` (a real expense can have that name). `droppedMoney`: a skipped row had money in it.
- `swCategory(name)` Splitwise category label → our id (fallback `general`).
- `checkTotals(file)` → mismatches between imported rows and Splitwise's totals.
- `swShares(row, ids)` → `{payment, amountMinor, shares}`: a 1→1 payment row becomes a payment; one payer rebuilds paid/owed from cost; several payers keep the nets.

### Realtime (`realtime.ts`)
- `channelFor(userId)` → `"user:<id>"`; `REALTIME_EVENT = "changed"`.

## Rules and invariants
- No floats in money except `fx.ts` (`ponytail:` note at `fx.ts:2`).
- Every tie-break uses `byId`, so results are deterministic across platforms.
- `computeShares` guarantees Σpaid = Σowed = amount; DB re-checks.
- Pure: no Date.now, no I/O (callers pass `today`, `rates`).

## Tests
One `*.test.ts` per module in `packages/core/src` (allocate, balances, categories, currencies, debts, fx, money, spending, splits, splitwiseCsv). Property tests use `prng.ts`. Run `bun test src` in `packages/core` or `bun run test` at the root.

## Gotchas
- `getCurrency` throws on unknown codes; `convertMinor` catches that and returns null.
- `expenseDebts(shares)` and `simplifyDebts(nets)` are two entry points to the same greedy settle (shares vs nets); `sumIn` stays exported as the tested building block of `combineTotals`.
- Dates: a `YYYY-MM-DD` string is a calendar date (never shifted by timezone); longer strings are instants. No `Intl`, so Hermes and browsers agree.
- `swShares` with several payers uses the nets as paid/owed, so the stored amount is Σpositive nets, not the CSV cost.

## Known issues
None.
