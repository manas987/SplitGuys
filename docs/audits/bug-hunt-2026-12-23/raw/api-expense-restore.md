# api-expense-restore: POST /api/expenses/[id]/restore (and the server code it calls)

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise/apps/web/src/server.

### [medium] Restoring a non-group expense recreates a debt between two people who are no longer friends
- Where: features/Expenses/lifecycle.ts:30-31 (restore only calls `lockEligible`); features/Expenses/expenseWrite.ts:90-93 (non-group eligibility checks only me<->others)
- Trigger: A, B, C, no group; B paid 30, split equally (so C owes B 10). Delete it. B removes C as a friend (allowed: the deleted expense is outside the ledger). A, still friends with both, restores it. Restore succeeds and does not re-create the B-C friendship.
- Impact: C owes B 10 but `POST /api/payments` between them returns 422 (not friends). A's later delete or amount edit of the same expense also returns 422 via `requireSettleable` (settleable.ts:44-47), so A cannot undo the restore. B or C can recover only by re-adding the other. Contradicts the "no unsettleable debt" rule (docs/server/features/Expenses.md, B-36).
- Confidence: high
- Fix idea: in restore, after `lockEligible`, call `requireSettleable(c, e.groupId, shares, [])` (the same pairwise friendship check delete uses; the user locks are already held).

### [low] Restoring a deleted payment bypasses the no-overpayment rule (the debt can be paid twice)
- Where: features/Expenses/lifecycle.ts:25-36 (no `requireOwed`); rule enforced only at features/Payments/paymentsService.ts:53-69
- Trigger: A owes B 10. Record payment P1 (10), delete it, record payment P2 (10, accepted because the debt is back). Restore P1 (for example from the Activity feed).
- Impact: both payments count, so B now owes A 10, a state `POST /api/payments` refuses to create ("That balance is already settled").
- Confidence: high (behaviour); medium that it is unwanted, since restore is an explicit action
- Fix idea: when restoring an `isPayment` row, run the `requireOwed` check under the same per-pair lock and return 422 `OVERPAYMENT`.

## Checked, no issue found
Route wiring (auth, CSRF origin check, per-user write limit, uuid params), error mapping, 404 for non-visible / removed member / deleted group, lock order against remove member / delete group / remove friend / delete account, deleted users, replay and concurrent double restore (single activity row), activity payload and visibility, realtime ping after commit, response shape.
