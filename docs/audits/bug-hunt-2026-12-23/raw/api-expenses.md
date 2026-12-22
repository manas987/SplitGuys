# api-expenses: /api/expenses (GET list/search, POST create)

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise (working tree, including uncommitted changes). Traced by reading code; no tests or DB run.

### [high] Non-group create can save an expense the creator has no share in, then answers 404
- Where: apps/web/src/server/features/Expenses/expenseWrite.ts:83 and expensesService.ts:33-35, :52; packages/core/src/splits.ts:81 (zero/zero rows are dropped)
- Trigger: groupId null, payer = friend B, split "shares" {me:0, C:1} (or exact {me:"0", C:total}; B and C are my friends). The "must be a payer or participant" and "2+ people" checks look at the submitted ids, so both pass; computeShares then drops me. The tx commits, then getExpense -> requireVisible finds no share and no group -> 404. The web/mobile form sends a "0" entry as filled (expenseForm.ts `filled`).
- Impact: a debt C->B is created (and B, C are befriended) but the creator is told it failed and can never see, edit or delete it. A retry with the same id also returns 404; a retry after changing fields gets a new id and can add a second debt.
- Confidence: high
- Fix idea: in prepare(), after computeShares, for !groupId require that the resulting shares include `me` (and 2+ people), else 422.

### [low] Non-group "at least 2 people" guard is bypassed by zero entries
- Where: apps/web/src/server/features/Expenses/expensesService.ts:33
- Trigger: groupId null, payer me, split exact {me: total, friend: "0"} (or shares {me:1, friend:0}). involved() is 2, shares end up as only me.
- Impact: exactly the orphan the guard says it prevents: the expense appears on no friend or group page (only All expenses); the friend never sees it.
- Confidence: high
- Fix idea: same fix as above (check the computed shares, not the input ids).

### [low] Upper-case user ids take a different advisory lock, so a create can slip past a balance check
- Where: apps/web/src/server/features/shared/access.ts:125 (`hashtext('user:' || $1::text)` on the raw string); validator accepts upper-case uuids (common.ts `Uuid`)
- Trigger: hand-crafted POST of a group expense with participants' userIds in upper case, concurrent with deletion of that group. checkEligibility casts to uuid and matches, but the shared lock key differs from the exclusive one setDeleted takes (Groups/groupsService.ts:75, lower-case ids), so the delete does not wait and its ledger check misses the uncommitted expense. (Member removal is still covered by the membership row locks.)
- Impact: a group can be deleted while an expense with an open balance lands in it.
- Confidence: medium
- Fix idea: lowercase ids in lockUsers (`ids.map(s => s.toLowerCase())`) or in the zod Uuid schema.

### [low] NUL characters (and lone surrogates in description) return 500 instead of 400
- Where: packages/validator/src/expenses.ts:45-46, :86 (`description`, `details`, `q`); errors.ts has no mapping for Postgres data errors
- Trigger: GET /api/expenses?q=a%00b, or POST with description "x\u0000" (Postgres rejects NUL in text); description ending in an unpaired surrogate (a truncated emoji) is rejected by the jsonb activity payload.
- Impact: 500 INTERNAL for bad input; the offline queue retries 500s, so a queued create with such text keeps failing.
- Confidence: medium
- Fix idea: refine these strings to reject \0 and unpaired surrogates.

### [low] "Load more" boundary moves if the cursor expense's date is edited, skipping rows
- Where: apps/web/src/server/features/Expenses/expensesService.ts:174-179
- Trigger: page 1 ends at expense X (10 Jun); someone changes X's date to 1 Jan; fetch page 2 with that cursor. The boundary is read from X's current row; the date inside the cursor is validated and then ignored.
- Impact: every expense between 1 Jan and 10 Jun is missing from the next page (or rows repeat if X moves later) until a full refetch.
- Confidence: high
- Fix idea: use the cursor's date as the boundary date (put created_at in the cursor too) rather than re-reading the row.
