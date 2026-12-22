# api-expense-comments: /api/expenses/[id]/comments (GET, POST) and its callers

All findings are traced by reading code; none were run.

### [medium] Web drawer offers a comment box that can only fail (deleted expense, deleted group, removed member)
- Where: apps/web/src/components/ExpenseDrawer.tsx:141; apps/web/src/components/Comments.tsx:59-81; apps/mobile/src/features/expenses/ExpenseDetailScreen.tsx:43
- Trigger: Open a soft-deleted expense on web (the drawer shows "This expense was deleted") and post a comment. Also: a removed group member, or anyone viewing an expense in a deleted group, on web or mobile.
- Impact: The composer is enabled, but POST always returns 404 (`requireWritable(..., {live:true})`). Web shows "Couldn't post the comment. Try again."; mobile shows "Not found". Offline, web says "Comment saved offline" and it fails later. Mobile hides the composer only for the deleted-expense case.
- Confidence: high
- Fix idea: render the web composer only when `!deleted`, and hide it on both apps when the viewer cannot write (deleted group, not a member).

### [low] NUL or unpaired surrogate in a comment returns 500 instead of 400
- Where: packages/validator/src/comments.ts:6; apps/web/src/server/features/Comments/commentsService.ts:30-35
- Trigger: POST `{"content":"a\u0000b"}` (Postgres text rejects 0x00), or `{"content":"\ud800"}` (the activity payload keeps the escape and jsonb rejects it).
- Impact: 500 INTERNAL and an error log for bad input. A queued client also retries 500 up to 4 times. Bidi override characters are accepted too, although `Name` rejects them.
- Confidence: high (NUL), medium (surrogate)
- Fix idea: refine `content` to reject `\u0000` and unpaired surrogates.

### [low] Deleted comment text stays in the deleter's cached activity feed
- Where: packages/api-client/src/react/mutations.ts:93
- Trigger: Post a comment, view Activity, then delete the comment and return to Activity.
- Impact: `deleteComment` invalidates only `["expenses"]`. The server removes the text from the activity payload, but the client keeps showing the excerpt (`staleTime: Infinity`, persisted, no ping for comment deletes) until another change or an app restart or tab focus.
- Confidence: high
- Fix idea: add `keys.activity()` to that `invalidate`.

### [low] Comment list load failure shows as "No comments yet" (mobile) or as nothing (web)
- Where: apps/mobile/src/features/expenses/Comments.tsx:20; apps/web/src/components/Comments.tsx:13,31-32
- Trigger: GET comments returns 500 or a network error and nothing is cached.
- Impact: Mobile states there are no comments (`!items.length && !q.isPending`). Web shows only the heading. Neither has an error or retry.
- Confidence: high
- Fix idea: branch on `q.isError` with a short error and retry.

### [low] Offline comment delete pauses silently and is lost on restart
- Where: apps/mobile/src/features/expenses/Comments.tsx:22; apps/web/src/components/Comments.tsx:18-20; packages/api-client/src/react/offline.ts:34
- Trigger: While offline, confirm "Delete comment?", then close the app or tab before reconnecting.
- Impact: The mutation is not in `QUEUED`, so it pauses with no feedback and is not persisted. The comment the user "deleted" stays visible to everyone.
- Confidence: medium (relies on React Query's default `networkMode: "online"` for mutations)
- Fix idea: check `onlineManager.isOnline()` and toast, as the mobile composer does.

### [low] Replay of a saved comment returns 404 if access changed in between
- Where: apps/web/src/server/features/Comments/commentsService.ts:27-28
- Trigger: A queued POST commits but the response is lost; before the retry, the expense is deleted or the author is removed from the group.
- Impact: `requireWritable` runs before `createOnce`, so the retry gets 404 and the client lists "Couldn't save" for a comment that was saved. `createExpense` checks the client id first.
- Confidence: high
- Fix idea: move the access check inside the `create` callback, keeping a `requireVisible` outside it.

### [low] Access and soft-delete check is not in the insert transaction
- Where: apps/web/src/server/features/Comments/commentsService.ts:27-37
- Trigger: POST runs concurrently with deleting the expense or group, or removing the commenter from the group, landing between `requireWritable` and the insert.
- Impact: A comment and a `comment_created` activity (pinging members) are written on a deleted expense, or by a just-removed member.
- Confidence: high (narrow window)
- Fix idea: inside `withTx`, call `requireWritable(c, ..., {live:true, lock:true})`, locking the membership row as well.

### [low] Activity excerpt cuts emoji in half
- Where: packages/core/src/activity.ts:21
- Trigger: A comment over 60 characters with an emoji straddling UTF-16 index 56/57.
- Impact: The feed shows a broken replacement glyph before the ellipsis.
- Confidence: high
- Fix idea: truncate by code points (`Array.from`).

### [low] Text typed while a comment is sending is erased
- Where: apps/web/src/components/Comments.tsx:25; apps/mobile/src/features/expenses/Comments.tsx:55
- Trigger: Send a comment on a slow connection and start typing the next one before the response arrives (the input stays editable).
- Impact: `onSuccess` calls `setText("")` and discards the new draft.
- Confidence: high
- Fix idea: clear only if the text still equals what was sent.

### [low] GET comments is unbounded
- Where: apps/web/src/server/features/Comments/commentsService.ts:17-20
- Trigger: An expense accumulates thousands of comments (300 per hour per user, no per-expense cap; system edit notes add more).
- Impact: Every open returns and renders the whole thread, and the client persists it in device storage.
- Confidence: high
- Fix idea: cap to the newest N or add keyset pagination.

Checked with no finding: visibility/IDOR on list and create, CSRF/origin, UUID path validation, per-user create rate limit, SQL parameterisation, id-collision handling (409), author joins for system/deleted users, activity `visible_to`, client id on queued creates, double submit (both apps), drawer keyed by expense id.
