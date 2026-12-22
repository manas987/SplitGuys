# x-money-splits: packages/core money + split math

Reviewed: money.ts, currencies.ts, allocate.ts, splits.ts, types.ts, errors.ts, expenseForm.ts, settle.ts, balances.ts, debts.ts, fx.ts, spending.ts, display.ts, splitwiseCsv.ts, the money validators, and their web/mobile/server callers. All file:line below checked against the current code. No wrong-money or remainder bug found in the core arithmetic.

### [medium] Web: editing an expense that includes a member who left the group keeps them hidden in the split
- Where: apps/web/src/components/AddExpenseModal.tsx:90-92, ExpenseComposer.tsx:50, SplitEditor.tsx:44; packages/core/src/expenseForm.ts:260
- Trigger: group expense split equally among A, B, C; C is removed; A opens Edit on web. Only A and B are listed, but form.included still holds C, so the preview divides by 3. Save is enabled.
- Impact: server rejects with "Everyone in the expense must be a group member"; with no receipt the modal has already closed with "Changes saved" and the row then shows failed. The user cannot see C to remove them (only unchecking someone and re-checking them happens to drop C). If C was the payer, the select shows another name while form.payer is still C. Mobile handles this (`left`/`gone`); web does not.
- Confidence: high (traced, not run in a browser)
- Fix idea: as on mobile, include expense users in web `members`, mark ex-members and block Save until removed.

### [low] Comma as decimal mark turns into a 10x/100x value for 0- and 3-decimal currencies, including percentages
- Where: packages/core/src/settle.ts:27-28 (used by all amount and split inputs)
- Trigger: KWD on a comma-decimal keyboard, type "1,5": the field becomes "15". JPY percent split, type "3,5": "35" (verified by running sanitizeAmountInput).
- Impact: amount silently becomes 15 instead of 1.5 KWD. Treating the comma as a thousands separator is deliberate, but it also applies to percent fields, and a KWD user with only a comma key cannot enter decimals.
- Confidence: high for the behaviour, medium that it counts as a bug
- Fix idea: for 3-decimal currencies and percent fields treat "," as ".", or only drop a comma followed by exactly three digits.

### [low] Non-group "only me" guard is bypassed by zero-value participants
- Where: apps/web/src/server/features/Expenses/expensesService.ts:21-33; packages/core/src/splits.ts:74
- Trigger: friend expense of 10, payer me, exact split me=10, friend=0 (verified: buildExpenseInput returns ok with a single share for me). involved() counts 2, computeShares drops the friend.
- Impact: the expense is saved with only my share, so it does not appear on the friend's page or to the friend, which the guard's comment says should be refused.
- Confidence: high
- Fix idea: check the number of computed shares (or distinct users with paid/owed > 0) after computeShares.

### [low] Percent split rejects ".5"
- Where: packages/core/src/expenseForm.ts:88
- Trigger: percent field ".5" (parsePercent returns null, verified) although amount fields accept ".5".
- Impact: "Check the amounts" on valid input.
- Confidence: high
- Fix idea: `^(\d{0,3})(?:\.(\d{0,2}))?$` and require at least one digit.

### [low] Negative adjustments may be impossible to type in mobile browsers
- Where: apps/web/src/components/SplitEditor.tsx:83
- Trigger: web on iOS Safari, Adjust mode: inputMode="decimal" keypad has no minus key.
- Impact: a negative adjustment can only be pasted.
- Confidence: medium (not tested on a device)
- Fix idea: inputMode="text" (or a sign toggle) in adjustment mode.
