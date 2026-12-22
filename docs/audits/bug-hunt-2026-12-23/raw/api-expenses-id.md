# api-expenses-id: /api/expenses/[id] (GET, PATCH, DELETE)

Paths are relative to apps/web/src/server/features/Expenses unless noted.

### [medium] Edit sends the new contents to people who were just removed and can no longer see the expense
- Where: expensesService.ts:90 (passes `oldIds` as `extra`), expenseWrite.ts:154-162 (payload built from the NEW row and shares)
- Trigger: A, B, C are on a non-group expense. A PATCHes it: drops C, and sets description "Surprise gift for C" and a new amount. The same happens when an expense is moved to a group C is not in.
- Impact: C's Activity (GET /api/activity) shows the new description, amount, netByUser of the new participants and the new groupId, while GET /api/expenses/:id returns 404 for C.
- Confidence: high
- Fix idea: log a second activity for removed-and-no-longer-visible users with only the old description/amount/currency and their own prevNet.

### [medium] Moving an expense to another group (or out of the group) is silent for the old group
- Where: expensesService.ts:73-91 (no note for a groupId change), expenseWrite.ts:154-162 (`members` = new group's only)
- Trigger: group G1 has members A, B, C. A PATCHes an A/B expense with `groupId: G2` (or null).
- Impact: C gets no activity row and no realtime ping, although the expense vanished from G1 and G1's (simplified) debts can change for C. The history comments also say nothing about the move, so A and B cannot see it happened either. C's screen stays stale until a manual refetch.
- Confidence: high
- Fix idea: when `old.groupId !== d.groupId`, add `memberIds(old.groupId)` to `extra` (with old-group payload) and push a "Moved from X to Y" note.

### [low] Any edit of a non-group expense silently re-creates friendships that people removed
- Where: expenseWrite.ts:127-132 (called on update, expensesService.ts:79)
- Trigger: non-group expense A, B, C (A is friends with both). B and C are settled and one removes the other. A later fixes a typo in the description (PATCH).
- Impact: B and C are friends again, with no consent, no `friend_added` activity and no notice.
- Confidence: high
- Fix idea: on update, befriend only pairs that involve a participant who was not on the expense before.

### [low] The "non-group needs someone else" guard is bypassed with a zero share
- Where: expensesService.ts:33 (counts `involved(i)`, not the resulting shares)
- Trigger: PATCH (or create) a non-group expense: payer me 100, split exact `[{me,"100"},{friend,"0"}]` (or percent/shares 0). `computeShares` drops the friend (packages/core/src/splits.ts, final filter).
- Impact: an expense with only my share is saved, the state the guard says is refused ("would show up nowhere": no friend, no group). On edit, the friend silently loses access to it.
- Confidence: high
- Fix idea: apply the check to `shares.length < 2` after `computeShares`.

### [low] NUL character or lone surrogate in description/details returns 500
- Where: packages/validator/src/expenses.ts:45-46 (no control-character check, unlike `Name`); surfaces at expenseWrite.ts:101 / :155 logActivity
- Trigger: PATCH with `"description": "a\u0000"` (Postgres rejects NUL in text), or `"a\ud800"` (escape rejected by the jsonb activity payload).
- Impact: 500 INTERNAL instead of 400. An offline client treats 5xx as retryable and keeps re-sending a write that can never succeed.
- Confidence: medium (from Postgres encoding rules, not run against a DB)
- Fix idea: refine both fields to reject `\x00` and unpaired surrogates.
