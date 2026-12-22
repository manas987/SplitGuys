# api-me: API route /api/me (GET, PATCH, DELETE) and the server code it calls

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [high] Account deletion with group net zero but direct debts leaves debts nobody can settle
- Where: apps/web/src/server/features/Me/deleteAccount.ts:24-29 (group check uses `netByCurrency` only), apps/web/src/server/features/Groups/membersService.ts (removeMemberIn, same test), apps/web/src/server/features/Payments/paymentsService.ts requireOwed
- Trigger: group with simplify off (the default, migration 0007), members A, B, U. A pays 10 owed wholly by U; U pays 10 owed wholly by B. U's net is 0, so DELETE /me succeeds and removes U.
- Impact: the group still shows "B owes Deleted user 10" and "Deleted user owes A 10". B -> U payment is 422 (not a member); B -> A is 422 OVERPAYMENT (only original debts are accepted when simplify is off). A and B keep non-zero nets, so they cannot leave, delete the group or delete their own accounts unless someone finds and turns on "simplify debts". A's friend/dashboard totals can keep a phantom "Deleted user owes you" even after that.
- Confidence: high
- Fix idea: when the group has simplify off, also refuse (leave and delete) while `pairwiseDebts` of the group ledger involve the user.

### [medium] Deleted account's email stays in the invite rate-limit table, contrary to the privacy and deletion pages
- Where: apps/web/src/server/features/Me/deleteAccount.ts:43 (clears only `code-fail:` and `auth-code-email:`), apps/web/src/server/mail/invite.ts sendInvites (key `invite-to:<email>`, 7-day window)
- Trigger: someone invites x@y.com (placeholder is mailed); x signs up and deletes the account within 7 days.
- Impact: plaintext email remains in `rate_limits` for up to 7 days. DeleteAccountInfoView.tsx:30 says rate-limit records with your email are deleted, and PrivacyView.tsx:28,49 say such records last at most 1 h / 24 h. The test "rate-limit rows carrying the user's email are removed" does not cover this key.
- Confidence: high
- Fix idea: add `invite-to:${email}` to the cleared keys and mention the 7-day invite counter on the privacy page.

### [medium] Deleting an account while an expense involving the user is being saved can deadlock (500)
- Where: apps/web/src/server/features/Me/deleteAccount.ts:19-20 (row `FOR UPDATE` taken before the advisory lock)
- Trigger: an expense/payment tx holds the shared advisory lock on U (lockEligible); DELETE /me then locks U's users row FOR UPDATE and waits for the exclusive advisory lock; the writer inserts expense_shares / created_by referencing U, whose FK check needs FOR KEY SHARE on that row and blocks.
- Impact: Postgres aborts one of the two with 40P01, which errorResponse maps to 500 INTERNAL (either the other person's expense save or the deletion fails).
- Confidence: high (lock order traced; not reproduced against a database)
- Fix idea: call `lockUsers(c, [userId], true)` before the `SELECT ... FOR UPDATE` (or use `FOR NO KEY UPDATE`).

### [medium] Adding the user as friend/member concurrently with their deletion re-links the deleted account
- Where: apps/web/src/server/features/Friends/friendsService.ts addFriend; Groups/membersService.ts addMember; shared/users.ts findOrInvite (status read without a lock); Groups/groupsService.ts createGroup (friend check outside the tx)
- Trigger: B adds U (by email or id) while U's DELETE /me is in flight. B reads U as active/friend, the FK check on the insert waits for the deletion to commit, then the insert succeeds.
- Impact: a friendship or group membership with "Deleted user" exists after deletion; the `friend_added` activity inserted after the scrub keeps U's real name permanently. Non-group eligibility (expenseWrite.ts checkEligibility) only checks friendship, not status, so new expenses can then be put on the deleted user.
- Confidence: medium
- Fix idea: in these add paths take `lockUsers([targetId])` (shared) and re-read the target's status before inserting.

### [low] Last two members deleting their accounts at the same time leave a live, empty group
- Where: apps/web/src/server/features/Me/deleteAccount.ts:37-41
- Trigger: U and V are the only members; both DELETE /me concurrently. Each tx still sees the other's uncommitted membership in the `NOT EXISTS`.
- Impact: group with zero members is never soft-deleted and its invite link still lets anyone holding it join and see the history.
- Confidence: high (narrow window)
- Fix idea: lock the group rows (`SELECT ... FOR UPDATE`) in id order before removing members.

### [low] A PATCH /me in flight during deletion restores a name on the anonymised row
- Where: apps/web/src/server/features/Me/meService.ts:17-21 (no status condition)
- Trigger: PATCH {name:"Real Name"} passes auth, then waits on the row locked by DELETE /me from another device; after commit the UPDATE applies.
- Impact: a deleted account shows the real name again in everyone's history; nothing can fix it afterwards.
- Confidence: high (narrow window)
- Fix idea: add `AND status = 'active'` to the UPDATE.

### [low] Name can be entirely invisible
- Where: packages/validator/src/common.ts Name
- Trigger: PATCH /me {"name":"\u200B"} (zero-width space is not removed by trim and is not in the rejected class).
- Impact: the user appears with a blank name to everyone (lists, balances, activity).
- Confidence: high
- Fix idea: reject names that are empty after stripping `\p{Cf}` and whitespace.
