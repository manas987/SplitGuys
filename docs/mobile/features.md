# Mobile features

> Per-folder notes for `apps/mobile/src/features`: the expense form, settle, groups, import, spending, join and the rest. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `features/expenses/` | form, detail, row, sheets, split maths helpers |
| `features/settle/` | settle-up screen + pure debt helpers |
| `features/groups/`, `friends/`, `home/`, `activity/`, `account/`, `auth/`, `join/`, `import/`, `spending/`, `shared/` | screens per area |
| `features/format.ts` | `balanceWords`, `nonZero`, `debtText`, `activityText`, `effectText`, `groupByMonth`, `isoDate` (local date), `payerSummary`, `errorMessage`, `userMeta` |
| `features/dates.ts` | `shortDate`, `relativeTime`, `dayLabel`, `groupByDay`, `monthGrid`, `MONTH`, `retryText` |

## How it works
### Expense form (`expenses/ExpenseFormScreen.tsx`)
1. Props `{initial: With, expense?}`; `With = {groupId|null, friendIds[]}`. `usePeople(w)` → group members (from `queries.group`) or me + chosen friends; also `defaultCurrency`, `groupName`.
2. **WhoField** (`WhoField.tsx`, new expenses only): "With you and: [chips] type…". Focused, it filters groups (by name) and friends (by name/email); picking a group replaces everything, friends add up; backspace on empty removes the last chip. Edit mode shows a read-only chip instead.
3. A `useEffect` on `[ready, peopleKey]` builds the form: edit → `formFromExpense(expense, ids)`; otherwise `newForm(...)` keeping typed description/amount/category/details. `base` holds the baseline for `isDirty`.
4. Description auto-suggests a category (core `suggestCategory`) until the user picks one. Amount input uses `sanitizeAmount` (commas → dots, digits and `+ - * / x × ÷ ( )` allowed; evaluated by `parseMoney`).
5. Chips open sheets: `PayerSheet` (single radio or multi with amounts), `SplitSheet` (`SPLIT_LABEL`, one row per person with the unit suffix), `CurrencySheet`, `CategorySheet` (`PickerSheets.tsx`), `DateSheet`, receipt (`pickReceipt`: camera or library via an Alert), Note.
6. Preview line from `preview(form, me)` ("$10.00 each · you get back $20.00"); split errors from `buildExpenseInput`.
7. Leaving with unsaved changes asks "Discard changes?" (`usePreventRemove` + `useConfirm`).
8. **Save**: without a receipt → `fire()` (create or update), toast, `router.back()` immediately; offline toast says it syncs later. With a receipt → `mutate` and on success upload the receipt, then go back; offline (`null` result) → toast asks to attach the receipt later.

### Split form state (`expenses/splitForm.ts`, `formState.ts`)
- `ExpenseForm {description, amount, currencyCode, category, date, details, groupId, people, payer (id or "multi"), payerAmounts, splitType, included (equal/adjustment), values}`.
- `newForm`, `formFromExpense(e, people)`, `parsePercent` ("33.33" → 3333 bp, null when invalid or > 100), `buildExpenseInput(f)` → `{ok, body}` or `{ok: false, error}` (validated with core `computeShares`), `preview`, `leftover(f, "split"|"payers")`.
- `formState.ts`: `sanitizeAmount`, `switchSplit` (shares default to 1 each), `splitPreview` (owed per person), `isDirty`.
- Twin of web `lib/splitForm.ts` with known drift (C-01).

### Expense detail, rows, comments
- `ExpenseDetailScreen`: shares, `ReceiptImage` (Bearer header via `receiptHeaders`), upload/remove receipt, `Comments` (`CommentComposer` pinned in the Screen footer, long-press delete), edit/delete/restore.
- `ExpenseRow`: pending rows show "Saving"; tapping a failed one calls `dismissWrite`. `expenseText.ts`: `nameIn`, `expenseMeta`, `myNetWords` (payments read "settled").
- `CategoryTile`, `categoryLabel` (bare "Other" names its group).

### Settle (`settle/`)
- `SettleScreen` params `groupId | friendId`, optional `from`, `to`, `currency`. Group → `myDebts(group.simplifiedDebts, me)` (equals the original debts when simplify is off); friend → `friendDebts(friendId, me, balances)` from `queries.friend`. `pickDebt` preselects a deep-linked debt. Amount + date → `paymentBody(debt, amount, groupId, date)` → `useCreatePayment().fire`, haptic, toast, back.
- `settle.ts`: `myDebts`, `friendDebts`, `paymentBody` (parses with `parseMoney`), `pickDebt`.

### Groups (`groups/`)
`GroupsScreen` (list), `NewGroupScreen` (name, type, friends), `GroupDetailScreen` (`GroupCover` colour/icon by type with halftone hills, expenses with `useWithPending`, `GroupBalances`), `GroupSettingsScreen` (rename, add from friends or by email, remove/leave, invite via `useShareInvite` → OS share sheet, reset link, delete/restore). No simplify toggle, type or currency editing on mobile (F-01).

### Friends, home, activity, account
- `FriendsScreen`, `AddFriendScreen`, `FriendDetailScreen` (per-group balances, expenses with friend filter, Add expense, Settle, Remove).
- `HomeScreen`: totals (`combineTotals` with fx), `shared/BalanceTrail` (`BalanceTrail`, `BalancePill`), empty states linking to `/import`.
- `ActivityScreen`: infinite feed, Restore for deleted expenses.
- `AccountScreen`: name, default currency, Appearance (`Appearance.setColorScheme`), Spending, Import, sign out; `DeleteAccountScreen` with `deleteAccountError` mapping (wrong code stays on screen; `DELETED_NOTICE` after success).

### Join, import, spending
- `JoinScreen` (`/join/<code>` App Link): `useInvitePreview`, join → toast → `router.replace("/groups/<id>")`. Signed-out links are replayed after sign-in (`state/pendingJoin.ts`).
- `ImportGuideScreen`: explains the export; the import itself runs on the website (`Linking.openURL(EXPO_PUBLIC_API_URL + "/import")`).
- `SpendingScreen` + `SpendingCharts` (`RankedBars`, `MonthBars`, plain Views): core `summarizeSpending` over `/me/spending` rows, in my default currency (≈ when converted).

## Rules and invariants
- Money never through `Number()` (`splitForm.ts` header); preview and validation use core `computeShares`.
- Every pressable has a `testID` for `e2e/smoke.ts`.
- Queued writes (`fire`) close the screen immediately; balances move only when the server confirms.

## Tests
`expenses/splitForm.test.ts`, `formState.test.ts`, `expenseText.test.ts`, `settle/settle.test.ts`, `account/deleteAccount.test.ts`, `home/importPrompt.test.ts` (source grep), `features/format.test.ts`, `dates.test.ts`.

## Gotchas
- Double-tap Save can create duplicates (B-01); settling a group debt from a friend uses `groupId: null` (B-06).
- Edit mode: people come from the friends list (B-07) and a `peopleKey` change rebuilds the form (B-08); people can't be changed (U-04).
- `keyboardType="numbers-and-punctuation"` is iOS-only (B-15); camera permission denial does nothing (U-14).

## Known issues
B-01, B-06, B-07, B-08, B-15, U-03, U-04, U-05, U-11, U-12, U-13, U-14, U-17, C-01, C-02, C-03, C-04, C-05, C-06, F-01, F-07.
