# m-friend-add: Mobile route apps/mobile/src/app/friends/add.tsx

Paths: screen = apps/mobile/src/features/friends/AddFriendScreen.tsx; server = apps/web/src/server.
Traced statically (screen, UI kit, mutation and query setup, API client, validator, route, service, invite mail, delete-account). No tests run.

### [medium] Offline, "Add friend" spins forever with no message, then may be lost or fire later unseen
- Where: apps/mobile/src/features/friends/AddFriendScreen.tsx:12-17; packages/api-client/src/react/offline.ts:23-31, 34, 253-254; apps/mobile/src/state/queryClient.ts:15
- Trigger: airplane mode, fill the form, tap "Add friend".
- Impact: `addFriend` is not queued and `networkMode: "offlineFirst"` is set for queries only, so React Query pauses the mutation: endless spinner, no offline notice. Leaving the screen leaves it to send later on reconnect with no toast or error; killing the app drops it (only QUEUED writes are persisted).
- Confidence: high
- Fix idea: add `mutations: { networkMode: "always" }` for non-queued writes (queued ones keep the default), so it fails at once with "Can't reach the server".

### [low] Validation errors show as "Invalid request", always under the Email field
- Where: apps/mobile/src/features/friends/AddFriendScreen.tsx:19-21; apps/web/src/server/http/route.ts:93-96; packages/validator/src/friends.ts:6, common.ts:39-45
- Trigger: email "bob@gmail" (no client check, button enabled), or a valid email with a 101-character name.
- Impact: the user sees only "Invalid request" under Email, even when the Name is at fault. "Name is required to invite a new user" also appears under Email.
- Confidence: high
- Fix idea: parse with the shared `AddFriend` schema on the client and put each message on its own field.

### [low] Old server error stays on the Email field after the email is edited
- Where: apps/mobile/src/features/friends/AddFriendScreen.tsx:19-20
- Trigger: submit an address the server rejects, then correct it.
- Impact: red border and old message stay until the next submit (`add.reset()` is never called).
- Confidence: high
- Fix idea: call `add.reset()` in `onChangeText` when `add.error` is set.

### [low] "Add a friend" from a new expense ends on the friend page, and the friend is not selected
- Where: apps/mobile/src/features/friends/AddFriendScreen.tsx:13 (entry: apps/mobile/src/features/expenses/WhoField.tsx:77)
- Trigger: new expense, type a name with no match, "Add a friend", submit.
- Impact: `router.replace` opens /friends/{id}; the user must go back, then find and pick the new friend. The typed name is not carried over either.
- Confidence: high
- Fix idea: pass a return param from WhoField; `router.back()` and preselect the friend.

### [low] A failure after commit returns 500 for a saved friend, and the invite is never sent
- Where: apps/web/src/server/features/Friends/friendsService.ts:41-42; apps/web/src/server/mail/invite.ts:50-61
- Trigger: a transient DB error in `sendInvites` or `balancesWith` after the transaction committed.
- Impact: the screen shows "Internal server error"; a retry gets "Already friends", and the new placeholder is never mailed (later adds find it and skip the mail).
- Confidence: high
- Fix idea: catch and log `sendInvites` errors; do not fail the request on post-commit work.

### [low] Adding someone while they delete their account can leave a friendship with "Deleted user"
- Where: apps/web/src/server/features/Friends/friendsService.ts:34-39; apps/web/src/server/features/Me/deleteAccount.ts:17-18, 41-55
- Trigger: `addFriend` reads the user as live while their `deleteAccount` is in flight; the friendship insert waits on the row lock, then succeeds after the delete commits.
- Impact: a friendship with a deleted user survives, and the `friend_added` payload keeps their real name after anonymization.
- Confidence: medium (tiny window; not reproduced)
- Fix idea: in `addFriend`, `lockUsers` both ids (shared) and re-check status before `befriend`.
