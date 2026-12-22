# api-group-restore: POST /api/groups/[id]/restore

### [medium] Restored group keeps deleted accounts as members: new expenses fail by default, and mobile cannot remove them
- Where: apps/web/src/server/features/Groups/groupsService.ts:81 (restore only clears deleted_at); apps/mobile/src/features/groups/GroupSettingsScreen.tsx:93; packages/core/src/expenseForm.ts:53; apps/web/src/server/features/Expenses/expenseWrite.ts (checkEligibility)
- Trigger: A, B, C are settled in a group. The group is deleted, C deletes their account (memberships in deleted groups are kept), then A restores. A adds an expense in the group with the default equal split.
- Impact: The form preselects every member, including "Deleted user" (web AddExpenseModal.tsx:90, mobile usePeople.ts; `included: people`), so the save fails with 422 "Everyone in the expense must be a group member", although the person is listed as a member. On mobile the remove button is hidden for deleted users, so every expense needs them unticked by hand until someone removes them from the web app. The server side (kept membership, never eligible) is documented; the failing default and the missing mobile remove are not.
- Confidence: high
- Fix idea: In the restore transaction, delete group_members rows of users with status = 'deleted' whose net in the group is zero.

### [low] Restore can bring back a second live copy of an imported group
- Where: apps/web/src/server/features/Groups/groupsService.ts:81; apps/web/src/server/features/Import/importService.ts:30-33
- Trigger: Import a Splitwise CSV (settled history), delete the group, import the same file again (allowed, since existingImport skips deleted groups and the imports row is repointed to the new group), then restore the old group.
- Impact: Two live copies of the same history. Spending charts and group totals count every expense twice, which the ALREADY_IMPORTED check is meant to prevent, and the old copy is no longer tracked in imports.
- Confidence: medium
- Fix idea: On restore, return 409 if the same user and file hash now point to another live group (needs the hash kept per group), or accept it and document it.

## Checked, no issue found
- Auth, CSRF origin check, per-user write rate limit, uuid param check.
- Non-members and removed members get 404 (requireMember with FOR SHARE on the membership row).
- Restoring a live group and concurrent double restore are no-ops (conditional UPDATE, no duplicate activity).
- Activity row, visibility and after-commit ping; response is groupDetail.
- No balance check is needed on restore: delete requires a settled group and writes to deleted groups are rejected.
- Error mapping; client invalidation of useRestoreGroup.
