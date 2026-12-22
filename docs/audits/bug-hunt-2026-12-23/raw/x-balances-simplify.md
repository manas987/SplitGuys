# x-balances-simplify: core balances/debts/simplify/settle and server usage

Setup used below ("chain"): in one group, B pays 10 for A, then C pays 10 for B. Nets: A -10, B 0, C +10. Original debts: A->B 10, B->C 10. Simplified: A->C 10.

### [high] After paying a simplified debt, the server still accepts the old direct debt, so the same money can be paid twice
- Where: apps/web/src/server/features/Payments/paymentsService.ts:58-62 (cap = max over `originalDebts` and `simplifiedDebts`); packages/core/src/balances.ts:35-51 and 58 (direct debts are never cancelled by a payment to a third person); packages/core/src/debts.ts:75-81 (friend page offers them); lock at paymentsService.ts:37
- Trigger: chain, simplify on. A pays C 10 as suggested; the group is now settled (simplified debts empty, all nets 0). A's friend page for B still shows "A owes B 10" with Settle, because original debts are now A->B, B->C, C->A. POST /api/payments {from: A, to: B, 10} passes the cap. The two payments can also be sent concurrently, since the advisory lock is per pair.
- Impact: A pays 20 for a 10 debt; the group then shows B owing A 10. The "no overpaying" rule is broken by a button the app itself offers. Dashboard totals also show A owing 10 and being owed 10 in a settled group, and removeFriend (friendsService.ts:85) refuses. The display mismatch is already noted as B9 in docs/product/roadmap-v3.md:22 ("needs a product decision"); the accepted second payment is not. Verified by running core on this chain.
- Confidence: high
- Fix idea: in a group, also cap the amount at min(-net(from), net(to)); take the B9 decision for the display.

### [high] A member with zero net can leave while direct debts still run through them, leaving a debt nobody can settle
- Where: apps/web/src/server/features/Groups/membersService.ts:63-64 (checks net only); apps/web/src/server/features/Expenses/expenseWrite.ts:73-78 (payment needs both parties to be members); apps/web/src/components/GroupBalances.tsx:18,69 and MyGroupDebts.tsx:15,33; apps/mobile/src/features/groups/GroupBalances.tsx:30-43
- Trigger: chain, simplify off (the default since migration 0007). B's net is 0, so B leaves (or deletes their account, apps/web/src/server/features/Me/deleteAccount.ts:25,34). Suggested payments remain "A owes Former member 10" and "Former member owes C 10", each with Settle.
- Impact: both payments fail with 422 NOT_PARTICIPANT_ELIGIBLE; A->C fails with OVERPAYMENT (no such direct debt). A still owes and C is still owed, so neither can leave and the group cannot be deleted. The only ways out are turning Simplify on (nothing says so) or re-adding B, which is impossible if the account was deleted. The same gap lets apps/web/src/server/features/Expenses/settleable.ts:28-37 (net-only check) allow edits that change a former member's direct debts.
- Confidence: high
- Fix idea: when any original debt would involve a non-member, return net-based (simplified) debts for that group and accept payments against them.

### [medium] removeFriend checks the combined balance, so offsetting group and non-group debts strand the non-group one
- Where: apps/web/src/server/features/Friends/friendsService.ts:85-86 (compare deleteAccount.ts:21-26, which checks each ledger separately)
- Trigger: A owes B 10 in a group; B owes A 10 outside groups. The combined balance is 0, so A can remove B as a friend. The friend page still lists both debts with Settle.
- Impact: the non-group payment fails with 422 (not friends, expenseWrite.ts:81-84), and that expense cannot be deleted either (settleable.ts:39-43). After the group debt is paid, B is left with an unpayable debt until they become friends again.
- Confidence: high
- Fix idea: refuse removal when the friend balance of the non-group ledger alone is non-zero.

### [low] A payment racing an expense delete or edit can exceed what is owed
- Where: apps/web/src/server/features/Payments/paymentsService.ts:37-40; apps/web/src/server/features/Expenses/lifecycle.ts:16
- Trigger: A owes B 10 from one expense. A records the payment while B deletes the expense. Both take only shared user locks and the delete never takes the `pay:` lock, so the cap is computed from the ledger before the delete commits.
- Impact: both succeed and B now owes A 10, an advance the app says it does not allow. It can be settled back.
- Confidence: medium (traced, not reproduced against a database)
- Fix idea: have payments and expense writes take a common per-group lock.
