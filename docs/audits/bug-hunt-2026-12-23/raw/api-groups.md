# api-groups: GET/POST /api/groups (list, create)

### [medium] Create group while offline spins forever, is not persisted, and can fire later by surprise
- Where: packages/api-client/src/react/mutations.ts:52 (createGroup, plain mutation); offline.ts:21 (queryDefaults sets no mutation networkMode), offline.ts:19/`shouldDehydrateMutation` (only QUEUED persisted); apps/web/src/components/NewGroupDialog.tsx:27 and apps/mobile/src/features/groups/NewGroupScreen.tsx:32 (no offline check)
- Trigger: go offline, fill New group, tap Create. React Query's default networkMode "online" pauses the mutation.
- Impact: button spins with no message. If the app is killed, the group is silently lost. If the user leaves the form and the app stays alive, the group is created on reconnect with no toast or navigation; a second attempt made meanwhile produces two groups.
- Confidence: high (pause is React Query default; no override found)
- Fix idea: set `networkMode: "always"` on non-queued mutations so they fail at once with the "Can't reach the server" message.

### [medium] Retrying a create whose response was lost makes a duplicate group
- Where: packages/validator/src/groups.ts:6 (no client id); apps/web/src/server/features/Groups/groupsService.ts:33-48
- Trigger: POST /api/groups commits, but the response is lost (connection drop, 30 s client timeout in client.ts) or the post-commit `groupDetail` at line 48 fails (500). The form shows an error; the user taps Create again.
- Impact: two identical groups, each with all members added and an activity entry for everyone. Expense and payment creates are protected by client ids; group create is not.
- Confidence: high
- Fix idea: accept an optional client `id` on CreateGroup (one per form) and return the existing group on repeat, as `createOnce` does.

### [low] Friend check runs outside the create transaction, so a deleted or removed friend can be added
- Where: apps/web/src/server/features/Groups/groupsService.ts:31-43
- Trigger: `friendsAmong` passes, then before the insert commits that friend deletes their account (deleteAccount.ts takes an exclusive `lockUsers`, but createGroup takes no lock and does not see/block it) or removes the creator as friend.
- Impact: a new live group with a "Deleted user" member (deleteAccount already selected that user's memberships, so it never removes this one), or a non-friend added. Narrow window.
- Confidence: medium (traced; race not reproduced)
- Fix idea: move the check inside withTx after `lockUsers(c, [me, ...others])`.

### [low] Web Groups page replaces the cached list with an error when a refetch fails
- Where: apps/web/src/views/GroupsView.tsx:40-41
- Trigger: groups are cached, then a refetch of GET /api/groups fails (server 500, or network failure while navigator.onLine is true). `q.error` is checked before `q.data`.
- Impact: the offline-first cached list disappears behind ErrorState although the data is still there.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [low] Mobile New group has no length limit on the name, and neither app caps 50 members
- Where: apps/mobile/src/features/groups/NewGroupScreen.tsx:36 (no maxLength; web has 100); packages/validator/src/groups.ts:8-10; both member pickers
- Trigger: paste a name over 100 characters on mobile, or select 51+ friends on either app, then Create.
- Impact: 400 shown only as "Invalid request", with no hint what is wrong.
- Confidence: high
- Fix idea: `maxLength={100}` on the input and stop selection at 50 with a message.

### [low] A lone surrogate in the group name gives a 500
- Where: packages/validator/src/common.ts (`Name`); groupsService.ts:44 (activity payload into jsonb); shared/activity.ts
- Trigger: crafted POST /api/groups with `{"name":"a\ud800"}`. `Name` accepts it; the text column stores U+FFFD, but JSON.stringify writes `\ud800` into the jsonb payload, which Postgres rejects.
- Impact: 500 and a rolled-back create instead of 400. Only reachable by a hand-made request.
- Confidence: medium (not run against a database)
- Fix idea: add `\p{Cs}` to the rejected characters in `Name`.
