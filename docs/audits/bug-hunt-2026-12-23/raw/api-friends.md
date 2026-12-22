# api-friends: API route `/api/friends` (GET list, POST add by email/userId)

All paths are under /Users/manaskushwaha/Desktop/projects/Splitwise.

### [medium] Adding a friend while they delete their account leaves a friendship with a deleted user and keeps their real name
- Where: apps/web/src/server/features/Friends/friendsService.ts:34-39 (takes no `lockUsers`), against apps/web/src/server/features/Me/deleteAccount.ts:17-55
- Trigger: B's `DELETE /me` is in its transaction (user row FOR UPDATE, friendships deleted, not yet committed). A sends `POST /friends` for B (email or userId) and reads B as `active`. The `friendships` insert waits on B's row lock (FK check), then succeeds after B's delete commits.
- Impact: A has "Deleted user" in their friends list. The `friend_added` activity is written after the anonymising UPDATE (deleteAccount.ts:46-50), so it permanently keeps B's real name. A can also create non-group expenses with the deleted account, since they count as friends.
- Confidence: medium (narrow window, traced in code, not run)
- Fix idea: in the add transaction, `lockUsers(c, [me, u.id])` (shared) and then re-read the user's status.

### [low] Web add-friend forms report every validation error as "They're new here. Add their name too."
- Where: apps/web/src/components/AddFriendDialog.tsx:30; apps/web/src/components/ComposerContext.tsx:34
- Trigger: enter `bob@localhost` or `a@b` with a name filled in. The browser's `type="email"` accepts it (the composer has no form validation at all), but zod `Email` rejects it with 400 `VALIDATION_ERROR`. A name containing a bidi or control character does the same.
- Impact: the user is told to add a name they have already entered, and cannot tell that the email or name is what is wrong. Mobile shows only "Invalid request".
- Confidence: high
- Fix idea: show the "add their name" text only when the name is empty and the error has no `details` (the service's "Name is required" error has none).

### [low] The "Add" button for people in your groups fails silently
- Where: apps/web/src/views/FriendsView.tsx:37; apps/web/src/views/FriendView.tsx:38
- Trigger: click Add and get 429 (60 per hour), 409 `ALREADY_FRIENDS` (added on another device with a stale list), 404, 500 or a network error.
- Impact: the spinner stops and nothing else happens. These calls have no `onError`, and no global mutation error handler exists.
- Confidence: high
- Fix idea: pass `onError` that toasts the error message.

### [low] Add friend while offline spins with no message, and the write is lost on reload
- Where: packages/api-client/src/react/mutations.ts:49 (plain mutation, not in `QUEUED`; default mutation `networkMode` is "online"); apps/web/src/components/AddFriendDialog.tsx:45; apps/mobile/src/features/friends/AddFriendScreen.tsx:20
- Trigger: go offline and submit the add-friend form.
- Impact: React Query pauses the mutation, so the button spins indefinitely with no offline message. Reloading or killing the app drops it. Cancelling and submitting again queues a second send.
- Confidence: medium
- Fix idea: set `networkMode: "always"` on non-queued mutations so they fail with "Can't reach the server".

### [low] A failure after the commit returns 500 for a friend that was added, and the invite is never sent
- Where: apps/web/src/server/features/Friends/friendsService.ts:41-42; apps/web/src/server/mail/invite.ts:58-85
- Trigger: a database error or pool timeout in `sendInvites` (name lookup or `rateLimit`) or in `balancesWith`, after `withTx` has committed.
- Impact: the client sees "Internal server error"; a retry gets 409 "Already friends". If `sendInvites` was what failed, the new placeholder is never emailed, because later adds find the existing row.
- Confidence: high (path), rare in practice
- Fix idea: catch and log errors from `sendInvites`.

### [low] The added person's activity feed names them in the third person
- Where: packages/core/src/activity.ts:38 (payload written at apps/web/src/server/features/Friends/friendsService.ts:38)
- Trigger: Alice adds Bob; Bob opens Activity.
- Impact: Bob reads "Alice added Bob as a friend" instead of "Alice added you as a friend". `member_added` already handles `uid === meId`; `friend_added` does not.
- Confidence: high
- Fix idea: use "you" when `uid === meId`.

### [low] Pressing Enter twice in the composer's "Add person" sends two requests and the new friend is not selected
- Where: apps/web/src/components/ComposerContext.tsx:28-37, 42-45
- Trigger: press Enter twice quickly. The key handler ignores `add.isPending` and the empty-email check that the button enforces. `useMutation` runs the per-call `onSuccess` only for the latest `mutate`.
- Impact: the second request gets 409 (or a unique-violation 409), so an error is shown and the added person is not ticked on the expense. The old error also stays visible during the next attempt and after Cancel and reopen, because `submit` never clears it.
- Confidence: high
- Fix idea: in `submit`, return if `add.isPending || !email.trim()`, and call `setError(null)`.
