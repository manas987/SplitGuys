# web-activity: Web /activity page, its expense drawer, and its client API calls

Checked against the current working tree (includes the uncommitted changes).

### [high] A failed "load more" or background refetch replaces the whole feed with an error
- Where: apps/web/src/views/ActivityView.tsx:85
- Trigger: Page 1 is loaded and the page 2 request fails (500 or network drop), or a focus/ping refetch fails over cached data. TanStack Query v5 sets `error` and keeps `data`.
- Impact: All loaded or cached activity disappears behind "Something went wrong". The "Couldn't load more · Retry" sentinel (lines 91, 103) is never visible after a failed page. Breaks the offline-first cache.
- Confidence: high
- Fix idea: Show ErrorState only when `q.error && !q.data`.

### [medium] Delete, Restore and Undo failures in the expense drawer are silent
- Where: apps/web/src/components/ExpenseDrawer.tsx:90, :101
- Trigger: Open an expense from Activity, press Delete, Restore or the Undo toast; the server answers 422 (someone involved left), 404 or 500.
- Impact: Nothing tells the user it failed. A failed queued delete stays in the mutation cache but /activity shows no pending or failed list.
- Confidence: high
- Fix idea: Pass `onError` that toasts the server message.

### [medium] member_removed wording: "You removed you" and "removed someone"
- Where: packages/core/src/activity.ts:20 and :37; apps/web/src/views/ActivityView.tsx:71
- Trigger: (a) You leave a group (actor and userId are both you): "You removed you from a group". (b) You remove someone who shares no other live group with you: "You removed someone from Trip", because the payload has only userId and names come from current group members. Account deletion logs the same event.
- Impact: The history does not say who left or was removed.
- Confidence: high
- Fix idea: Handle `uid === actor.id` as "left", and log `memberName` in the payload.

### [medium] Deleted comment text stays in the feed on the device that deleted it
- Where: packages/api-client/src/react/mutations.ts:93
- Trigger: Delete your comment in the drawer opened from /activity. The server scrubs the text from `activities` but logs no activity, so no ping is sent.
- Impact: The feed (staleTime Infinity, persisted to localStorage) keeps showing the deleted text until a tab refocus or another event.
- Confidence: high
- Fix idea: Also invalidate `keys.activity()`.

### [medium] A deleted expense's drawer still offers commenting and receipt upload, which always fail
- Where: apps/web/src/components/ExpenseDrawer.tsx:111, :113
- Trigger: On /activity click the "added" or "updated" row of an expense that was since deleted (those rows stay clickable), then post a comment or add a receipt. Both require a live expense (commentsService.ts:23, receiptsService.ts:17, `live: true`).
- Impact: "Couldn't post the comment. Try again." or "Not found" on every attempt. Offline, the comment is reported as saved and fails later.
- Confidence: high
- Fix idea: Hide the composer and receipt actions when `deleted`.

### [low] Restore offline spins forever and is lost on reload
- Where: apps/web/src/views/ActivityView.tsx:58-60; packages/api-client/src/react/offline.ts:34
- Trigger: Offline, press Restore on a cached feed. `restoreExpense` is not in QUEUED, so the mutation just pauses and is not persisted.
- Impact: The button loads with no message, and reloading drops the restore silently.
- Confidence: high
- Fix idea: Disable Restore while offline and say why.

### [low] Restore is offered where it can never work, with "Try again"
- Where: apps/web/src/views/ActivityView.tsx:58-60; packages/core/src/activity.ts:54
- Trigger: The expense's group was deleted or you were removed from it (404), or a participant has left (422). The old rows stay visible to you.
- Impact: "Couldn't restore it. Try again." every time; the real reason is discarded.
- Confidence: high
- Fix idea: Toast `e.message`.

### [low] Offline delete leaves the drawer showing a live expense
- Where: apps/web/src/components/ExpenseDrawer.tsx:101
- Trigger: Offline, Delete in the drawer. It toasts "Delete saved offline", but the detail query is unchanged and the queued delete is not applied to the drawer.
- Impact: Delete, Edit and the comment box stay active; pressing Delete again queues a duplicate.
- Confidence: high
- Fix idea: Close the drawer on a queued delete, or apply the pending delete to it.

### [low] Being added as a friend reads as "X added <your own name> as a friend"
- Where: packages/core/src/activity.ts:38 (payload from friendsService.ts:38)
- Trigger: Alice adds you; `payload.userId === meId` is not checked.
- Impact: Third-person wording about yourself.
- Confidence: high
- Fix idea: Say "added you as a friend" when `uid === meId`.

### [low] A comment load failure shows an empty section
- Where: apps/web/src/components/Comments.tsx:13, :31-32
- Trigger: The comments GET fails, or the drawer is opened offline with no cached comments.
- Impact: No list, no "No comments yet", no error, no retry.
- Confidence: high
- Fix idea: Show an error line with retry when there is no data.

### [low] Text typed while a comment is posting is erased
- Where: apps/web/src/components/Comments.tsx:25
- Trigger: Post on a slow network and keep typing before the request returns (the input stays enabled).
- Impact: The new draft is wiped by `setText("")`.
- Confidence: high
- Fix idea: Clear only if the text still equals what was sent.

### [low] Activity opened offline with no cached feed shows a skeleton forever
- Where: apps/web/src/views/ActivityView.tsx:85
- Trigger: `me` is cached, the activity query is not, and the device is offline: the query stays pending with fetchStatus "paused".
- Impact: Endless loading placeholder; only the offline banner hints why.
- Confidence: medium
- Fix idea: When pending and paused, show an offline empty state.
