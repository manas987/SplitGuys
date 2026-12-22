# m-expense-new: Mobile route apps/mobile/src/app/expenses/new.tsx (create mode)

Full second pass after repo access was restored; replaces the earlier partial report. Traced by reading code; nothing was run on a device.
Paths: `form` = apps/mobile/src/features/expenses/ExpenseFormScreen.tsx.

### [high] Switching "who" to a group that has not loaded saves to the previous group or friends
- Where: form:60-68 (form is only rebuilt once `ready`), form:99, form:127-135; apps/mobile/src/features/expenses/usePeople.ts:30
- Trigger: description and amount filled for group A (or for friends); pick group B in "With you and" while B is not cached and the network is slow or off. `ready` is false, so `form` keeps A's groupId, people and currency while the chip shows B. Save stays enabled.
- Impact: the expense is created in A (or between the old friends) although the screen says B.
- Confidence: high
- Fix idea: disable Save while `!ready` or `form.groupId !== w.groupId`.

### [medium] Member or friend changes after the form is built are never applied to it
- Where: form:68 (deps `[ready, withKey]`), form:77; usePeople.ts:13,29
- Trigger: the form is built from the persisted, stale group/friends cache, then the refetch or live sync changes it. (a) New member: shown in the sheets but not in `form.included`. (b) Removed member: gone from `people` (so no row to untick) but still in `form.included`; `left` is always empty in create mode, so no hint. (c) `?friendId` missing from the cached friends list: form built with only you and not rebuilt when the friend arrives.
- Impact: (a) new member silently left out of an equal split. (b) the server answers 422 "Everyone in the expense must be a group member" (expenseWrite.ts:78); without a receipt the screen has already closed with an "added" toast and Retry can never succeed. (c) Save stays disabled with no one on the expense.
- Confidence: high
- Fix idea: reconcile `form.people`/`included` when the set of people ids changes.

### [medium] Tapping the already-selected split mode erases every typed value
- Where: apps/mobile/src/ui/Segmented.tsx:22 (calls `onChange` even when `o.value === value`); SplitSheet.tsx:33; packages/core/src/expenseForm.ts `switchSplit`
- Trigger: split by Exact, type amounts for five people, tap "Exact" again.
- Impact: all values are cleared (shares reset to 1 each), with no undo.
- Confidence: high
- Fix idea: in SplitSheet, ignore `t === mode`.

### [medium] Non-group splits that the server refuses are accepted by the form
- Where: packages/core/src/expenseForm.ts:162 (checks only `people.length < 2`); apps/web/src/server/features/Expenses/expensesService.ts:33, expenseWrite.ts:81
- Trigger: friend (no group) expense: untick the friend so the split is only you while you paid; or friend B paid and only friend C is in the split (you in neither).
- Impact: Save is enabled, the screen closes with `"X" added`, then the write fails with 422 and sits in "Waiting to sync" as failed; the typed form is gone.
- Confidence: high
- Fix idea: in `buildExpenseInput`, require that the involved ids (payer and split) include me and at least one other when there is no group.

### [medium] A failed save-with-receipt leaves a queued entry that can create a duplicate
- Where: packages/api-client/src/react/offline.ts:78,123-131 (failed mutations are kept); form:99,123-125
- Trigger: attach a receipt, Save, the request fails (timeouts exhausted, 500s, 422). The form stays open; change any field and Save again: `freshIdOnChange` issues a new id. The first failed entry is still listed with Retry.
- Impact: if the first request had reached the server (response lost), there are now two expenses; otherwise tapping Retry on the stale entry adds a second, outdated one.
- Confidence: high for the stale entry; medium for the lost-response case
- Fix idea: dismiss the failed mutation when the screen keeps the draft for editing.

### [medium] "Discard changes" during a save with a receipt does not discard; the save spinner can last minutes
- Where: form:71-73,123-125; offline.ts:81-82 (up to 12 retries on NetworkError, delays up to 30 s)
- Trigger: attach a receipt, Save while the server is slow or unreachable (device reports online), press X after waiting, choose "Discard" ("What you typed will be lost").
- Impact: the mutation keeps running; `done` still fires (it is a promise chain, offline.ts:130), so the expense is created and the receipt upload is attempted. If the app is killed instead, the persisted write replays without the receipt and without telling the user.
- Confidence: high for the create surviving Discard; medium for the upload error toast being lost after unmount
- Fix idea: block leaving while `pending`, or say the expense is already being saved.

### [medium] Add-expense shows an endless spinner when the group or friends cannot load
- Where: form:75; usePeople.ts:30,32
- Trigger: open expenses/new?groupId=X offline with X uncached, or for a group you can no longer access (404, not retried); or ?friendId offline with no friends cache.
- Impact: `ready` never becomes true: only the spinner, no error or retry.
- Confidence: high
- Fix idea: render the query's error/offline state with retry.

### [low] Adjustment field invites "+" but rejects it
- Where: SplitSheet.tsx:56 (placeholder "+0.00"); packages/core/src/expenseForm.ts:106-109; money.ts:37
- Trigger: split "Adjust", type "+5" (the sanitizer allows it).
- Impact: `parseMoney` treats it as arithmetic with no left operand and throws; "Check the amounts". Only "5" works.
- Confidence: high
- Fix idea: strip a single leading "+" in `signedMoney`.

### [low] Comma decimals are silently dropped in percent fields for 0- and 3-decimal currencies
- Where: SplitSheet.tsx:59; packages/core/src/settle.ts:27-28
- Trigger: currency JPY or KWD on a comma-decimal keyboard, split by %, type "3,5".
- Impact: the field becomes "35", i.e. 35% instead of 3.5%.
- Confidence: high for the transformation; medium that such a keyboard is used
- Fix idea: do not pass the currency code to the sanitizer for percent.

### [low] Fields stay editable while a save with a receipt is in flight, and the edits are lost
- Where: form:96-97,123-125
- Trigger: Save with a receipt, then change the amount before the response arrives.
- Impact: the old values are saved and the screen closes; a second Save is ignored (`sent.current`).
- Confidence: high
- Fix idea: disable the form while `pending`.

### [low] Groups with more than 50 members cannot use the default split
- Where: packages/validator/src/expenses.ts:18,22 (max 50); the form includes every member by default; no member cap was found in server/features
- Trigger: add an equal expense in a 51-member group.
- Impact: Save is enabled, then the server rejects it after the screen has closed.
- Confidence: medium (absence of a group size cap checked by grep only)
- Fix idea: validate the 50-person limit in `buildExpenseInput` or cap group size.

Checked without findings: bigint money parsing and allocation, todayIso/monthGrid/shortDate, payer picker, category suggestion, currency picker, date sheet, double-tap on Save (ref guard plus stable id), server idempotency (`createOnce`/`compareStored`), authorization on create and receipt upload, receipt size/type checks, dark-mode tokens on these screens, sheet keyboard avoidance.
