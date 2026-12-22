# api-comments-id: DELETE /api/comments/[id]

### [medium] Deleted comment text stays in the deleter's own Activity feed
- Where: packages/api-client/src/react/mutations.ts:93
- Trigger: View Activity (cached), then delete your comment on an expense and go back to Activity. `deleteComment` invalidates only `keys.expenses()`, not `keys.activity()`; queries use `staleTime: Infinity` and the server sends no ping for a delete.
- Impact: The "commented on ...: <text>" row still shows the deleted text (and is persisted to device storage) until an app/tab refocus, pull-to-refresh or an unrelated ping. The server scrubbed it, but the user sees that it did not.
- Confidence: high
- Fix idea: `invalidate(keys.expenses(), keys.activity())`.

### [low] Deleting an already-deleted comment errors and leaves it on screen
- Where: apps/web/src/server/features/Comments/commentsService.ts:44; packages/api-client/src/react/mutations.ts:93
- Trigger: Delete a comment on device A (no ping is sent), then delete the same still-visible comment on device B; or retry after the first DELETE committed but its response was lost. The server returns 404, and the client invalidates only on success.
- Impact: The comment stays in the list; web toasts "Couldn't delete the comment. Try again." and mobile shows "Not found" in red. Every retry fails the same way until something else refetches.
- Confidence: high
- Fix idea: In the client treat 404 on comment delete as success (or invalidate in onSettled).

### [low] Offline comment delete gives no feedback and is lost if the app closes
- Where: packages/api-client/src/react/mutations.ts:93,140; apps/web/src/components/Comments.tsx:18; apps/mobile/src/features/expenses/Comments.tsx:27
- Trigger: Offline, confirm "Delete comment?". `useDeleteComment` uses the default mutation networkMode ("online"), so it pauses; it is not in `QUEUED`, so it is not persisted and has no pending row.
- Impact: The dialog closes, the comment stays, and no message appears. If the app or tab is closed before reconnecting, the delete is silently dropped and others keep seeing the comment.
- Confidence: high
- Fix idea: When offline, toast "Deleting needs a connection" and do not call mutate.

### [low] An uppercase comment id deletes the comment but skips the activity-text scrub
- Where: apps/web/src/server/features/Comments/commentsService.ts:47-49
- Trigger: `DELETE /api/comments/<UPPERCASE-UUID>` by the author. `UUID_RE` is case-insensitive and `id = $1` matches as uuid, but `payload->>'commentId' = $3::text` is a case-sensitive text comparison with the stored lowercase id.
- Impact: 204, comment soft-deleted, but its text stays in everyone's activity feed permanently (a second delete returns 404). The official clients send lowercase ids, so only a hand-made or third-party request hits this.
- Confidence: high
- Fix idea: Add `id` to the UPDATE's RETURNING and pass that canonical value as `$3`.

### [low] Web: keyboard-only users cannot reach the comment delete button on desktop
- Where: apps/web/src/components/Comments.tsx:60
- Trigger: On a hover-capable device, Tab through the comment thread. The button is `visibility: hidden` until hover, so it is not in the tab order; `focus:visible` can never fire, and `group-focus-within` never fires because the row has no other focusable element.
- Impact: A comment cannot be deleted by keyboard.
- Confidence: high
- Fix idea: Use `opacity-0 group-hover:opacity-100 focus-visible:opacity-100` instead of `invisible`.

### [low] Comment delete scans the whole activities table
- Where: apps/web/src/server/features/Comments/commentsService.ts:46-50; apps/web/src/server/db/migrations/0001_init.sql:141-142
- Trigger: Any comment delete. The UPDATE filters on `type`, `expense_id` and `actor_id`; `activities` has no index on any of them (only `visible_to` and `created_at`).
- Impact: Each delete is a sequential scan inside a write transaction, slower as the feed grows.
- Confidence: high
- Fix idea: New migration with an index on `activities (expense_id)`.
