# api-group-members: POST /api/groups/[id]/members

### [medium] Adding a member races account deletion, leaving a "Deleted user" as member and friend
- Where: apps/web/src/server/features/Groups/membersService.ts:20-34 (no lock or re-check on the target user); shared/users.ts:29-34; Me/deleteAccount.ts:17-59
- Trigger: B deletes their account while A adds B (by userId or email). A's areFriends/findOrInvite passes on the old row; deleteAccount has already listed B's memberships. A's friendships/group_members inserts then succeed (the FK check only waits for deleteAccount's users-row lock; the row still exists).
- Impact: an anonymized, status='deleted' user is a live group member and A's friend. Mobile hides the remove button for deleted members (GroupSettingsScreen.tsx:100).
- Confidence: medium
- Fix idea: in the tx take `lockUsers(c, [userId])` (shared) and then re-read users.status, rejecting 'deleted'.

### [medium] Mobile group settings still offers add-member (and remove) on a deleted group
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:95-126 (not inside the `!group.deletedAt` guard used at :79 and :127)
- Trigger: open group settings for a soft-deleted group (deep link, or the screen still open when another member deletes it and live sync refetches), then tap a friend chip or "Add member".
- Impact: every attempt fails with "Not found". docs/server/features/Groups.md says a deleted group's settings offer only Restore (web does, GroupSettingsView.tsx:85).
- Confidence: high
- Fix idea: wrap the Members actions, "Add a friend" and "Add by email" in `!group.deletedAt`.

### [low] Member can be added while the group is being deleted
- Where: apps/web/src/server/features/Groups/membersService.ts:21-34; groupsService.ts:78-88
- Trigger: A adds C while B deletes the group. addMember locks only A's membership FOR SHARE (setDeleted takes FOR SHARE too, so no conflict) and never locks the groups row, so it passes `deletedAt` and inserts after or alongside the delete.
- Impact: a deleted group gains a member (with member_added activity and possibly an invite email to a group that no longer shows); C can restore it.
- Confidence: high
- Fix idea: `SELECT deleted_at FROM groups WHERE id=$1 FOR SHARE` in addMember (as joinByInvite does).

### [low] Per-address invite cap is bypassed with plus or dot aliases
- Where: apps/web/src/server/mail/invite.ts:58
- Trigger: add victim+1@gmail.com ... victim+10@gmail.com (or dot variants) by email. Each is a new placeholder with its own `invite-to:` key.
- Impact: one inbox gets 10 mails a day per sender account (200 app-wide), not "at most 3 a week"; B-44's recipient protection is weakened.
- Confidence: high
- Fix idea: strip `+tag` (and dots for gmail.com) when building the rate-limit key only.

### [low] App-wide invite cap (200/day) is above a Resend free-plan daily quota shared with sign-in codes
- Where: apps/web/src/server/mail/invite.ts:18; mail/mail.ts:58
- Trigger: if the deployment is on Resend's free plan (100 mails/day; plan not documented in the repo), about 10 throwaway accounts sending 10 invites each use the whole quota.
- Impact: sign-in code emails fail for the rest of the day, so nobody can sign in.
- Confidence: low
- Fix idea: set GLOBAL_LIMIT well under the provider's daily quota, reserving room for codes.

### [low] A failure after the commit returns 500 and the invite is lost for good
- Where: apps/web/src/server/features/Groups/membersService.ts:39-40; mail/invite.ts:49-61
- Trigger: the inviter-name SELECT or a rate_limits upsert fails (dropped DB connection) after the member tx committed.
- Impact: the client sees an error although the member was added; a retry gets 409 ALREADY_MEMBER, and the placeholder is never mailed (only newly created placeholders are).
- Confidence: medium
- Fix idea: wrap sendInvites in try/catch and log (it is shared with addFriend and import).

### [low] Invisible non-Cf characters get a domain past the link stripper
- Where: apps/web/src/server/mail/invite.ts:22-25
- Trigger: group or inviter name "evil.c\u034Fom" or "evil\uFE0F.com" (U+034F and variation selectors are Mn, not Cc/Cf). Checked with the same regex: the text is left unchanged.
- Impact: a domain that looks normal reaches the invite subject and body; whether a mail client auto-links it varies.
- Confidence: low
- Fix idea: also strip `\p{Default_Ignorable_Code_Point}` before LINKS.

### [low] Mobile: a stale add-member error stays up and hides later errors
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:44 (`add.error ?? remove.error ?? ...`), :136
- Trigger: add an existing member by email ("Already a member of this group"), then try to remove someone who has a balance.
- Impact: the screen still shows the old add error; the BALANCE_NOT_ZERO reason from the remove is never shown.
- Confidence: high
- Fix idea: `add.reset()` (and the others) before each new mutation, or show errors per action.

### [low] Mobile friend chips are not disabled while an add is pending
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:116-117 (web disables them, AddMemberForm.tsx)
- Trigger: double-tap "+ Sam" on a slow connection.
- Impact: two POSTs; the second returns 409 and a permanent "Already a member of this group" error appears after a successful add.
- Confidence: medium
- Fix idea: ignore presses while `add.isPending`.
