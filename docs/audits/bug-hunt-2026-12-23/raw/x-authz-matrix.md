# x-authz-matrix: Cross-route permission matrix (every API route x method x caller)

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise/apps/web/src/server unless they start with packages/.
Traced in code; no database run. Items marked [also: X] were found by a sibling hunter too: count once.

## Matrix

Caller notes, true for every `auth: true` route: signed out, **deleted user** and **placeholder** (invited) get 401
(`http/auth.ts` requires `users.status = 'active'`; a placeholder becomes active on first sign-in and inherits access).
Every path param must look like a uuid. Non-GET routes also pass the origin check.

Public: POST auth/start, auth/verify, GET health. Own data only (any signed-in user): auth/logout, me (GET/PATCH/DELETE),
me/spending, activity (`visible_to`), balances, fx, realtime/token, groups (GET/POST), friends (GET), import/*.

Group routes (the relationship to the group decides; friendship does not matter):

| Route x method | member | ex-member / stranger | deleted group, member |
|---|---|---|---|
| GET groups/:id | yes | 404 | yes, no balances |
| PATCH groups/:id | yes | 404 | 404 |
| DELETE groups/:id | yes (settled) | 404 | no-op |
| POST groups/:id/restore | yes | 404 | yes |
| POST groups/:id/members | yes (friend id, or any email) | 404 | 404 |
| DELETE groups/:id/members/:userId | yes, any member can remove any (documented) | 404 | 404 |
| POST, PATCH groups/:id/invite | yes | 404 | 404 |
| GET groups/:id/cover | yes | 404 | yes |
| POST, DELETE groups/:id/cover | yes | 404 | 404 |
| GET expenses?groupId= | yes | 404 (even if the ex-member can still GET single expenses) | yes |
| GET, POST invites/:code | yes (join is a no-op) | anyone with the code, ex-members too (documented) | 404 |

Expense routes (share = has an expense_shares row):

| Route x method | group member | ex-member with share | non-group share holder (friend or ex-friend) | no share, not a member |
|---|---|---|---|---|
| GET expenses/:id, comments, receipts/:id | yes | yes (read-only, documented) | yes | 404 |
| PATCH expenses/:id | yes | 404 | yes, all others must be my friends | 404 |
| DELETE expenses/:id | yes | 404 | yes; changed pairs must be friends | 404 |
| POST expenses/:id/restore | yes, all sharers members | 404 | yes, only me-to-others friendship checked (finding 4) | 404 |
| POST comments, POST/DELETE receipt | yes, any member (live expense and group) | 404 | yes, ex-friend too | 404 |
| DELETE comments/:id | author only | author only, though otherwise read-only | author only | author only |

Person routes:

| Route x method | friend | ex-friend or co-member (shared live group/expense) | stranger (incl. ex-friend with nothing shared) | deleted / placeholder target |
|---|---|---|---|---|
| GET friends/:userId, expenses?friendId= | yes | yes | 404 | same rule |
| DELETE friends/:userId | yes (settled) | 404 | 404 | deleted: friendship already removed |
| POST friends {userId} | 409 | adds | 404 | deleted 404; placeholder ok |
| POST friends / members {email} | 409 / adds | adds, no consent (documented) | adds, no consent | deleted emails are anonymised |
| POST expenses, payments (no group) | yes | 422 | 422 | placeholder ok |
| POST payments (group) | me and both parties must be members; I need not be a party | | 404 | deleted never eligible |

Single-resource lookups by id all check visibility, membership or authorship: no plain IDOR by guessed id found.

## Findings

### [critical] An upper-case userId bypasses the zero-balance check on remove/leave [also: api-group-member-remove]
- Where: http/route.ts:129-130; packages/validator/src/common.ts:6 (`/i`); features/Groups/membersService.ts:63-64
- Trigger: DELETE /api/groups/<g>/members/<UPPERCASE-USER-ID> (self or another member) while that user has a balance. SQL matches the uuid, `nets.get(userId)` misses the lower-case Map key.
- Impact: any member can remove anyone, or walk out, with an open debt that can then not be settled.
- Confidence: high
- Fix idea: lower-case path params once in route().

### [high] An upper-case userId also removes a friend despite an open balance
- Where: features/Friends/friendsService.ts:83-87; features/shared/access.ts:52 (`pair`); features/shared/access.ts:98 (`lockUsers`)
- Trigger: DELETE /api/friends/<UPPERCASE-ID> where the friend's id sorts below mine (about half of pairs). `pair()` then still orders correctly (upper-case sorts before lower-case), `areFriends` passes, but `balancesWith(...).get(friendId)` returns undefined.
- Impact: 204, friendship deleted with money owed. A debtor can cut off the creditor: non-group payments need friendship, so the debt is stuck until someone re-adds. The advisory lock also hashes a different string, so in-flight expenses are not waited for. api-friends-userId says this case only returns 404; that is true for the other ordering only.
- Confidence: high (comparison and Map miss reproduced in bun; not run against a DB)
- Fix idea: same as above (one fix).

### [high] A zero share lets me create or leave a non-group debt between two friends without being on it [also: api-expenses]
- Where: features/Expenses/expensesService.ts:33; features/Expenses/expenseWrite.ts:81, 127-132; packages/core/src/splits.ts:74
- Trigger: POST /api/expenses, groupId null, payer friend B, exact split {me:"0", C:total}. The "I am involved" and "2+ people" checks use submitted ids; computeShares then drops me (reproduced). PATCH with the same shape removes me from an existing expense.
- Impact: a debt C to B is committed, B and C are made friends although they may be strangers, and the caller gets 404 and can never see, edit or delete it.
- Confidence: high
- Fix idea: for !groupId, require the computed shares to include me and at least 2 users.

### [high] Removal checks the net only, so an ex-member can stay inside unpayable pairwise debts [also: api-group-member-remove, api-groups-id, api-me]
- Where: features/Groups/membersService.ts:63-64; features/Payments/paymentsService.ts:38, 58-61
- Trigger: simplify off. A owes B 10, B owes C 10; B (net 0) leaves or is removed.
- Impact: both debts stay listed; paying them is 422 (B not a member) and A to C is 422 OVERPAYMENT.
- Confidence: high
- Fix idea: block removal while originalDebts involve the user.

### [medium] Restore checks only "me and others are friends", unlike delete and edit
- Where: features/Expenses/lifecycle.ts:30; features/Expenses/expenseWrite.ts:81-85 [also: api-expense-restore]
- Trigger: non-group A, B, C expense paid by B, deleted; B unfriends C; A restores.
- Impact: a C to B debt between non-friends that C cannot pay. Inconsistent with requireSettleable (B-36).
- Confidence: high
- Fix idea: call requireSettleable(c, e.groupId, shares, []) in restore.

### [medium] An edit sends the new contents to people it just removed [also: api-expenses-id]
- Where: features/Expenses/expensesService.ts:90; features/Expenses/expenseWrite.ts:145-163
- Trigger: PATCH drops C and changes description/amount; `oldIds` are added to `visibleTo` with the new payload.
- Impact: C reads the new description, amount and nets in Activity while GET on the expense is 404.
- Confidence: high
- Fix idea: give removed, no-longer-visible users a separate entry with old values only.

### [medium] Add paths do not lock or re-check a target who is deleting their account [also: api-friends, api-group-members, api-me]
- Where: features/Friends/friendsService.ts:34-39; features/Groups/membersService.ts:22-33; features/Groups/groupsService.ts:31-43
- Trigger: B's DELETE /api/me overlaps A adding B as friend or member.
- Impact: a friendship or live membership with "Deleted user"; non-group eligibility checks friendship, not status.
- Confidence: medium
- Fix idea: lockUsers([target]) then re-read status inside the tx.

### [low] Any edit of a non-group expense re-creates friendships that people removed [also: api-expenses-id]
- Where: features/Expenses/expenseWrite.ts:127-132
- Trigger: A, B, C expense; B and C settle and unfriend; A fixes a typo.
- Impact: B and C are friends again without consent or an activity entry.
- Confidence: high
- Fix idea: on update, befriend only pairs that include a newly added participant.

### [low] Several writes check access outside their transaction [also: api-expense-comments, api-expense-receipt, api-group-invite]
- Where: features/Comments/commentsService.ts:23-24; features/Receipts/receiptsService.ts:17-35, 46-49; features/Groups/invites.ts:14-18
- Trigger: the caller is removed, or the expense/group deleted, between the check and the write.
- Impact: a just-removed member still comments, swaps a receipt or resets the invite link (narrow window).
- Confidence: high
- Fix idea: repeat requireWritable / requireMember(lock) inside the write tx.

### [low] PATCH /api/me can restore a name on a just-deleted account [also: api-me]
- Where: features/Me/meService.ts:18-19
- Trigger: PATCH authenticates, waits on the row locked by DELETE /api/me, then updates the anonymised row.
- Impact: the deleted account shows a real name again.
- Confidence: high (narrow window)
- Fix idea: add AND status = 'active'.

### [low] "Already imported" hands an ex-member the id of a group they left [also: api-import-preview]
- Where: features/Import/importService.ts:29-33
- Trigger: import, leave the group, preview the same file.
- Impact: the link is a 404 and re-import stays blocked.
- Confidence: high
- Fix idea: join group_members on the importer in existingImport.
