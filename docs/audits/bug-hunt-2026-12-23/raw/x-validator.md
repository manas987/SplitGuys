# x-validator: packages/validator (zod schemas + response types) vs server and client usage

All paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. Traced by reading code (working tree, including
uncommitted changes); nothing was run.

### [medium] Group size is unbounded but every expense schema stops at 50 people
- Where: packages/validator/src/expenses.ts:18,22 (split capped at 50); apps/web/src/server/features/Groups/membersService.ts:31 and invites.ts:41 (no member cap); apps/web/src/components/AddExpenseModal.tsx:90 (all members preselected); apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:65
- Trigger: a group reaches 51+ members (join link, add member, or CreateGroup with 50 memberIds plus the creator = 51). Add an expense with the default "everyone, equally".
- Impact: client-side preview/validation passes (computeShares has no cap), the server returns 400 "Invalid request" with no hint; offline it sits as a failed write. The default expense cannot be saved in that group.
- Confidence: high
- Fix idea: one shared MAX_MEMBERS enforced on create/add/join (and checked in buildExpenseInput).

### [medium] Web "Add friend" reports every validation error as "They're new here. Add their name too."
- Where: apps/web/src/components/AddFriendDialog.tsx:27; apps/web/src/components/ComposerContext.tsx:36; schema packages/validator/src/friends.ts:6, common.ts:39-45
- Trigger: type an email that the browser's type=email accepts but z.email() rejects (e.g. "bob@gmail" with no TLD), or a name over 100 characters (these name inputs have no maxLength), with the name field already filled.
- Impact: the user is told to add a name they already added; no way to learn the email is wrong.
- Confidence: high
- Fix idea: show that message only when the name is empty and the email is valid; otherwise "Check the email and name", and add maxLength={100}.

### [medium] CSV import skips IsoDate: dates before 1900 are stored, year 0000 is a 500
- Where: packages/core/src/splitwiseCsv.ts:74-77 (isDate has no year bound), :109 (only check); apps/web/src/server/features/Import/importService.ts:112-115 (writes r.date directly); rule it bypasses: packages/validator/src/common.ts:27-29
- Trigger: import a row dated 1899-12-30 (spreadsheet zero date) or a two-digit-year artefact such as 0024-03-01; or 0000-01-01.
- Impact: pre-1900 rows are saved but any edit is rejected ("Invalid request") unless the date is changed, and a page boundary on such a row yields "Invalid cursor" (server/http/pagination.ts:15). Year 0000 passes isDate, Postgres rejects it and the whole import returns 500.
- Confidence: high (1900 bypass), medium (0000 error path)
- Fix idea: skip rows with date < "1900" in parseSplitwiseCsv ("Missing date or cost").

### [low] Free text accepts NUL (and unpaired surrogates reach jsonb): 500 instead of 400
- Where: packages/validator/src/expenses.ts:45,46,71; comments.ts:6; imports.ts:5; common.ts:44-45 (Name blocks Cc but not lone surrogates); packages/core/src/importPicks.ts:10 (.slice(0,100) can cut an emoji in half)
- Trigger: POST an expense/comment whose text contains "\u0000", GET /expenses?q=%00, or import a file whose name puts an emoji across character 100 (the group name then goes into the activity jsonb payload, importService.ts:125).
- Impact: Postgres rejects the value, the client gets 500 INTERNAL; queued writes retry it 4 times and then stay failed. The import case fails every time until the name is edited.
- Confidence: medium (Postgres behaviour, not executed)
- Fix idea: one shared text refine rejecting \0 and !s.isWellFormed(); slice by code points in groupNameFromFile.

### [low] baseUpdatedAt regex lets impossible timestamps through to ::timestamptz
- Where: packages/validator/src/expenses.ts:64; apps/web/src/server/features/Expenses/sameContent.ts:14
- Trigger: PATCH /expenses/:id with baseUpdatedAt "2026-13-45T99:99:99Z" (hand-crafted request).
- Impact: Postgres "date/time field value out of range" surfaces as 500.
- Confidence: high
- Fix idea: use z.iso.datetime({ offset: true }) (check it accepts the microseconds form the server emits).

### [low] Name accepts invisible-only values
- Where: packages/validator/src/common.ts:44-45
- Trigger: name "\u200B" (or U+2060, U+3164): trim() keeps it, min(1) passes, the refine does not list it.
- Impact: a user or group with a blank-looking name in other people's lists and emails.
- Confidence: high
- Fix idea: also require at least one visible character (e.g. /[\p{L}\p{N}\p{S}\p{P}]/u).

## Checked, nothing to report
Money regexes and caps vs DB CHECKs; currency and category validation; every route with a JSON body applies its schema and
path params are checked in route.ts; PageQuery/SpendingQuery/cursor handling; response types vs the SQL aliases and service
return values (User, Friend, Group(Detail), Expense, Comment, Activity, Balances, SpendingRow, invites, import); client
maxLength on description, notes, comment and search (web and mobile) matches the server.
