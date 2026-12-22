# x-db-schema: apps/web migrations + db client

Paths are under /Users/manaskushwaha/Desktop/projects/Splitwise/apps/web/src/server. Traced by reading code; nothing was run.
Several of these also appear in route-level reports (payments, account deletion, import, members, comments); dedupe on merge.

### [medium] Moving an expense out of a group can land after that group was deleted
- Where: features/Expenses/expensesService.ts:59 (old group checked before the user locks), :34 (lockEligible re-checks only the new group), :82; compare features/Expenses/lifecycle.ts:17
- Trigger: group A is settled. One member PUTs an expense of A with `groupId: B` (or null) while another deletes A. Delete holds the exclusive user locks, the edit passes `requireWritable` (A still live) and waits; delete commits; the edit re-checks only B and writes. `requireSettleable` looks only at A's memberships, which survive the soft delete.
- Impact: the expense leaves a deleted group. A's frozen ledger is no longer zero, so restoring A brings back debts, breaking the "only a settled group may be deleted" rule.
- Confidence: high
- Fix idea: after `prepare`, call `requireWritable(c, id, me)` again, as deleteExpense does.

### [medium] Import, add-member, create-group and join take no user locks, so they can add a just-deleted account
- Where: features/Import/importService.ts:68,104,112; features/Groups/membersService.ts:26,32; features/Groups/groupsService.ts:31,41; features/Groups/invites.ts:41; against features/Me/deleteAccount.ts:17-18
- Trigger: account X is being deleted (row locked FOR UPDATE) while another user imports a CSV or adds X. The friend check passes on the old data, the INSERT waits on the FK lock, then succeeds after the deletion commits. No constraint refuses a member or share for a `deleted` user.
- Impact: a "Deleted user" becomes a group member; with an import it also carries a non-zero balance that nobody can settle (payments require an eligible, non-deleted member).
- Confidence: high (code path); the window is narrow
- Fix idea: in these transactions take `lockUsers` (shared) on the added ids, then re-check `status <> 'deleted'`.

### [medium] Payment lock is per pair, so two payments against one net debt both pass
- Where: features/Payments/paymentsService.ts:37 (lock key), :38 (only shared user locks)
- Trigger: simplify on; A owes B 10 and B owes C 10. Concurrent A->B 10 (direct) and A->C 10 (suggested) use different keys, read the same ledger and both insert.
- Impact: A pays 20 against a net debt of 10.
- Confidence: high
- Fix idea: key the advisory lock on the group (`pay:<groupId>`); keep the pair key for non-group payments.

### [low] Account deletion can deadlock with a concurrent expense or payment
- Where: features/Me/deleteAccount.ts:17-18
- Trigger: a write holds the shared advisory lock on X (features/Expenses/expenseWrite.ts:94) but has not inserted yet. deleteAccount(X) takes `users ... FOR UPDATE`, then waits for the exclusive advisory lock; the write's FK check on X then waits for that row lock.
- Impact: Postgres aborts one with 40P01, which `errorResponse` does not map, so 500.
- Confidence: high
- Fix idea: take the advisory lock before the row lock, or use `FOR NO KEY UPDATE`.

### [low] User advisory locks are keyed on the id's text, so letter case changes the lock
- Where: features/shared/access.ts:100 (`hashtext('user:' || $1::text)` with the client's string); same for features/Payments/paymentsService.ts:37
- Trigger: a hand-made client sends an upper-case userId or groupId. SQL treats it as the same uuid, but the lock key differs from the one removal, group delete and account deletion take.
- Impact: the write is not serialized with the balance check and can leave a debt on a removed member, or double-pay.
- Confidence: high
- Fix idea: `hashtext('user:' || $1::uuid::text)`, or lower-case in the `Uuid` schema.

### [low] No index on activities.expense_id; deleting a comment scans the whole table
- Where: features/Comments/commentsService.ts:47-48; db/migrations/0001_init.sql:128-142 (indexes only on visible_to and created_at)
- Trigger: any comment deletion once activities is large (it only grows).
- Impact: a sequential scan inside a transaction on every delete; also on any cascade from expenses.
- Confidence: high
- Fix idea: `CREATE INDEX ON activities (expense_id) WHERE type = 'comment_created'`.

## Checked, nothing to report
- All 11 migrations: CHECKs on amounts and currency, deferred balance trigger, ON DELETE behaviour (users, groups and expenses are never hard-deleted), ordering, advisory-locked idempotent runner, lock_timeout.
- Indexes for expense list, ledger, friendships, shares, comments, sessions, spending.
- withTx release and rollback, afterCommit, retryDead (reads only), no nested pool() acquisition inside a transaction.
- Not a finding: the app pool sets no statement_timeout or lock_timeout (db/client.ts:19). I found no concrete trigger that hangs it.
