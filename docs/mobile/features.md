# Mobile features

> Per-folder notes for `apps/mobile/src/features`: the expense form, settle, groups, import, spending, join and the rest. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `features/expenses/` | form, detail, row, sheets, split maths helpers |
| `features/settle/` | settle-up screen + pure debt helpers |
| `features/groups/`, `friends/`, `home/`, `activity/`, `account/`, `auth/`, `join/`, `import/`, `spending/`, `shared/` | screens per area |
| `features/format.ts` | `balanceWords`, `debtText`, `effectText` (one string from core `activityEffect`), `groupByMonth`, `payerSummary`, `errorMessage`. Shared wording and dates come from `@repo/core` |
| `features/dates.ts` | `retryText` (display dates are core `dates.ts`) |

## How it works
### Expense form (`expenses/ExpenseFormScreen.tsx`)
1. Props `{initial: With, expense?}`; `With = {groupId|null, friendIds[]}`. `usePeople(w)` → group members (from `queries.group`) or me + chosen friends; also `defaultCurrency`, `groupName`.
2. **WhoField** (`WhoField.tsx`, new expenses only): "With you and: [chips] type…". Focused, it filters groups (by name) and friends (by name/email); picking a group replaces everything, friends add up; backspace on empty removes the last chip. Edit mode shows a read-only chip instead.
3. A `useEffect` on `[ready, peopleKey]` builds the form: edit → `formFromExpense(expense, ids)`; otherwise `newForm(...)` keeping typed description/amount/category/details. `base` holds the baseline for `isDirty`.
4. Description auto-suggests a category (core `suggestCategory`) until the user picks one. Amount input uses `sanitizeAmount` (commas → dots, digits and `+ - * / x × ÷ ( )` allowed; evaluated by `parseMoney`).
5. Chips open sheets: `PayerSheet` (radio list, one payer), `SplitSheet` (`SPLIT_LABEL`, one row per person with the unit suffix), `CurrencySheet`, `CategorySheet` (`PickerSheets.tsx`), `DateSheet`, receipt (`pickReceipt`: camera or library via `actionSheet`), Note.
6. Preview line from `preview(form, me)` ("$10.00 each · you get back $20.00"); split errors from `buildExpenseInput`.
7. Leaving with unsaved changes asks "Discard changes?" (`usePreventRemove` + `useConfirm`).
8. **Save**: without a receipt → `fire()` (create or update), toast, `router.back()` immediately; offline toast says it syncs later. With a receipt → `mutate` and on success upload the receipt, then go back; offline (`null` result) → toast asks to attach the receipt later.

### Split form state (`@repo/core` `expenseForm.ts`, `formState.ts`)
- The form logic is shared with web in core (`ExpenseForm` with one `payer`, `newForm`, `formFromExpense`, `buildExpenseInput`, `preview`, `previewShares`, `leftover`, `switchSplit`, `isDirty`).
- `formState.ts`: only `sanitizeAmount` (C-02).

### Expense detail, rows, comments
- `ExpenseDetailScreen`: shares, `ReceiptImage` (wraps `shared/AuthImage`: expo-image with the Bearer header from `receiptHeaders`; group covers use it too), upload/remove receipt, `Comments` (`CommentComposer` pinned in the Screen footer, long-press delete), edit/delete/restore.
- `ExpenseRow`: pending rows show "Saving"; tapping a failed one calls `retryWrite`. `expenseText.ts`: `nameIn`, `expenseMeta`, `myNetWords` (payments read "settled").
- `CategoryTile`, `categoryLabel` (bare "Other" names its group).

### Settle (`settle/`)
- `SettleScreen` params `groupId | friendId`, optional `from`, `to`, `currency`. Group → core `groupSettleDebts(group, me)` (simplified or original debts per the group's setting); friend → `mineFirst(friendSettleDebts(friendId, me, groups), me)` from `queries.friend`. `pickDebt` preselects a deep-linked debt. Amount + date → `paymentBody(debt, amount, date)` → `useCreatePayment().fire`, haptic, toast, back. Partial payments show "₹X still owed after this"; more than owed is refused (no advances). Queued payments come off their debt (core `minusPending`) unless the same response lists them in `recordedPaymentIds` (already counted, B-116); `countPending` drives the "Counting N payments still waiting to sync" note.
- `settle.ts`: `paymentBody` (core `settleAmount`: valid, > 0, ≤ owed; returns `rest`), `pickDebt`. The screen keeps the chosen debt's key, not a copy, so amounts stay live; once paid it shows "That balance is already settled." (core `selectDebt`).
- Expense form: an imported multi-payer expense keeps its payers until money changes (a note says so); a stale edit is refused with a toast.

### Groups (`groups/`)
`GroupsScreen` (list; cover photo thumbnail when set), `NewGroupScreen` (name, type, default currency via `CurrencySheet` (blank = my default), friends), `GroupDetailScreen` (`GroupCover`: the cover photo when set, else colour/icon by type with halftone hills (dark mode: one ember `#3A1C10` for every type), my debts in this group ("You owe X $Y" / "X owes you $Y", from `simplifiedDebts`), "Total spent · Your share" via `groupTotalsLine` + `useFx`, expenses with `useWithPending` (no tabs: expenses only)), `GroupSettingsScreen` (rename, type, currency, a Balances section (`GroupBalances`: simplify toggle, suggested payments, member balances), cover photo via `pickReceipt("Cover photo")` + replace/remove, type chips and default currency (each saves on tap), add from friends or by email, remove/leave, invite via `useShareInvite` → OS share sheet, reset link, delete/restore). The simplify toggle lives in `GroupBalances`, shown in group settings.

### Friends, home, activity, account
- `FriendsScreen`, `AddFriendScreen`, `FriendDetailScreen` (per-group balances, expenses with friend filter, Add expense, Settle, Remove).
- `HomeScreen`: totals (`combineTotals` with fx), Groups then Friends via `HomeSection` (one card each, list scrolls inside the card, per-section settled toggle), `shared/BalanceTrail` (`BalanceTrail`, `BalancePill`), empty states linking to `/import`.
- `ActivityScreen`: infinite feed, filter chips (`ACTIVITY_FILTERS`/`activityMatches` from core, shared with web; an empty filter keeps loading older pages), Restore for deleted expenses.
- `AllExpensesScreen` (`/expenses`, from Account → All expenses): every expense across groups and friends by month, rows name their group (`ExpenseRow groupName`).
- `AccountScreen`: name, default currency, All expenses, Appearance (`Appearance.setColorScheme`), Spending, Import, sign out; `DeleteAccountScreen` with `deleteAccountError` mapping (wrong code stays on screen; `DELETED_NOTICE` after success).

### Join, import, spending
- `JoinScreen` (`/join/<code>` App Link): `useInvitePreview`, join → toast → `router.replace("/groups/<id>")`. Signed-out links are replayed after sign-in (`state/pendingJoin.ts`).
- `ImportScreen` + `ImportPeopleList`: the full Splitwise CSV import in the app, same flow and API as web (`/import/splitwise/preview`, `/import/splitwise`). Person matching and the group name from the file name are shared helpers in `@repo/core` (`importPicks.ts`).
- `SpendingScreen` + `SpendingCharts` (`RankedBars`, `MonthBars`, plain Views): core `summarizeSpending` over `/me/spending` rows, in my default currency (≈ when converted).

## Rules and invariants
- Money never through `Number()` (core `expenseForm.ts`); preview and validation use core `computeShares`.
- Every pressable has a `testID` for `e2e/smoke.ts`.
- Queued writes (`fire`) close the screen immediately; balances move only when the server confirms.

## Tests
`usePeople.test.ts`, `expenseText.test.ts`, `settle/settle.test.ts`, `account/deleteAccount.test.ts`, `features/format.test.ts`, `dates.test.ts`.

## Gotchas
- Edit mode shows "With you and" too: changing who rebuilds the form (keeps description, amount, currency, date, category, notes); unchanged who keeps the saved split. Rebuilds happen only when the chosen group/friends change (`withKey`), never on a refetch.
- Activity, dates, initials, person subtitles and settle options use the same `@repo/core` helpers as web (activity lines name the group; times read "5m ago"). Settle follows the group's Simplify setting (`groupSettleDebts`).
- A picked receipt can be removed (chip); a failed upload after save shows a toast.
- Amount fields use `decimal-pad` (adjustments `numeric`, for the minus) and core `sanitizeAmountInput`. Camera permission denied → Alert with "Open settings".

## Known issues
F-01, F-07.
