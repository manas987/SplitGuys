# x-account-lifecycle: user lifecycle (placeholder, claim, account deletion, deleted names, re-sign-up)

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. All traced by reading; nothing was run.
Also raised by another hunter (api-me.md) and re-checked here: the direct-debt, rate-limit, deadlock, re-link, two-members and PATCH items.

### [high] Deleting an account (or leaving) with a zero group net but direct debts leaves debts nobody can settle
- Where: apps/web/src/server/features/Me/deleteAccount.ts:25; apps/web/src/server/features/Groups/membersService.ts:63; apps/web/src/server/features/Payments/paymentsService.ts:38-39
- Trigger: group with simplify off (the default): B owes me 10 and I owe C 10, so my net is 0. I delete my account or leave.
- Impact: the B-to-me and me-to-C debts remain in the group, but payments need both parties to be current members, so they can never be cleared.
- Confidence: high
- Fix idea: also require no non-zero pairwise (original) debt involving the user before removal.

### [medium] Edit-history comments keep the real name after account deletion
- Where: apps/web/src/server/features/Expenses/expensesService.ts:78-87, 107-118; apps/web/src/server/features/Me/deleteAccount.ts:45-51
- Trigger: anyone edits an expense so that "Shares changed" or "Paid by changed" lists user X, then X deletes their account.
- Impact: the stored system comment ("Shares changed: Priya Sharma $5.00 → ...") still names X to everyone who can see the expense, contrary to "shown as Deleted user" on the privacy and deletion pages.
- Confidence: high
- Fix idea: rewrite the name in system comments on the user's expenses during deletion (or store ids and resolve on read).

### [medium] In a restored group, the deleted member is preselected in every new expense, so saving fails
- Where: apps/web/src/components/AddExpenseModal.tsx:90-93 and ExpenseComposer.tsx:59-61; apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:60-65; apps/mobile/src/features/groups/GroupSettingsScreen.tsx:93
- Trigger: settled group is deleted, a member deletes their account, someone restores the group and adds an expense with the default equal split.
- Impact: 422 "Everyone in the expense must be a group member" although the form lists them as one; the user has to know to untick "Deleted user" each time. Mobile also hides the Remove button for deleted members, so it cannot be fixed there.
- Confidence: high
- Fix idea: drop status "deleted" members from the default participants and allow removing them on mobile (or delete their memberships in deleted groups too).

### [medium] Data only the deleted user could see is kept forever
- Where: apps/web/src/server/features/Me/deleteAccount.ts:28-41
- Trigger: a user with a solo group (expenses, notes, receipt photos, cover photo) deletes their account.
- Impact: the group is only soft-deleted and has no members, so nobody can reach or purge it; the database rows and blob files remain. The deletion page says only data "shared with others" stays. Solo groups already soft-deleted before account deletion are the same.
- Confidence: high
- Fix idea: hard-delete groups with no other member or participant, including their receipt and cover blobs.

### [medium] The deleted account's email stays in the invite rate-limit table
- Where: apps/web/src/server/features/Me/deleteAccount.ts:43; apps/web/src/server/mail/invite.ts:56; apps/web/src/views/DeleteAccountInfoView.tsx:30; apps/web/src/views/PrivacyView.tsx:49
- Trigger: the user was added by email (invite mailed) and deletes their account within 7 days.
- Impact: the key `invite-to:<email>` survives up to 7 days (longer if no sweep runs), contrary to both pages. Re-inviting the freed address also still counts against the old cap.
- Confidence: high
- Fix idea: add `invite-to:<email>` to the keys cleared on deletion.

### [low] Adding a friend or member while that user is deleting re-links the deleted account
- Where: apps/web/src/server/features/Friends/friendsService.ts:35-37, 48-50; apps/web/src/server/features/Groups/membersService.ts:25-36
- Trigger: the status is read without a lock just before deletion commits; the friendship or membership insert then waits on the user row and succeeds afterwards.
- Impact: "Deleted user" reappears as a friend or member.
- Confidence: medium
- Fix idea: lock the target user row (FOR SHARE) and re-check status inside the transaction.

### [low] Account deletion can deadlock with an expense being saved
- Where: apps/web/src/server/features/Me/deleteAccount.ts:17-18
- Trigger: deletion takes the user row FOR UPDATE, then the exclusive advisory lock; an expense writer holds the shared advisory lock and then needs a key-share lock on that row for its expense_shares insert.
- Impact: one transaction is aborted and returns 500 (retry works).
- Confidence: medium
- Fix idea: take the advisory lock before the row lock.

### [low] The last two members deleting their accounts at once leave a live, empty group
- Where: apps/web/src/server/features/Me/deleteAccount.ts:37-41
- Trigger: both transactions run NOT EXISTS before seeing the other's uncommitted membership delete.
- Impact: a group with no members and a working invite link; whoever joins it sees its old history.
- Confidence: medium
- Fix idea: lock the group rows (FOR UPDATE) before removing the member.

### [low] A profile edit in flight during deletion restores a name on the anonymised row
- Where: apps/web/src/server/features/Me/meService.ts:17-21
- Trigger: PATCH /me authenticates, then its UPDATE waits on the row lock held by deletion.
- Impact: the deleted account shows the real or new name again.
- Confidence: high
- Fix idea: add `AND status = 'active'` to the UPDATE.

### [low] Activity reads "removed someone" (or "You removed you") when a person leaves or deletes their account
- Where: packages/core/src/activity.ts:20, 37; apps/web/src/views/ActivityView.tsx:71; apps/mobile/src/features/activity/ActivityScreen.tsx:35
- Trigger: account deletion logs member_removed with actor = removed user; names are looked up only among current group members.
- Impact: others see "Deleted user removed someone from Goa"; a leaver sees "You removed you from Goa".
- Confidence: high
- Fix idea: when payload.userId equals the actor, print "<who> left <group>".

## Checked, no issue found
Placeholder claim (same id, name replaced, status flip, code consumed in one transaction); sessions of deleted users
rejected (status = 'active'); re-sign-up with a deleted email creates a fresh row; friendships and sign-in codes removed;
deleted comments scrubbed from activity; receipts of shared expenses stay visible only to participants and members;
deleted users are refused on new expenses and as new friends.
