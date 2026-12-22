# api-activity: GET /api/activity (route, Activity service, payload writers, web + mobile consumers)

### [medium] A failed refetch or next page replaces the whole cached feed with an error screen
- Where: apps/web/src/views/ActivityView.tsx:88 (`q.error ? <ErrorState>` before the list); apps/mobile/src/features/activity/ActivityScreen.tsx:54
- Trigger: Feed is loaded (or restored from the offline cache). A background refetch (ping, app start, focus) gets a 500 twice or the server is unreachable while "online", or `fetchNextPage` fails on scroll. TanStack sets `error` and keeps `data`.
- Impact: All loaded/cached entries disappear behind the error state. The web sentinel's "Couldn't load more · Retry" (`failed={q.isFetchNextPageError}`) is unreachable. Contradicts offline-first and the "cached data over errors" item (A-10).
- Confidence: high
- Fix idea: Show ErrorState only when `q.error && !q.data`; let the sentinel/footer handle next-page errors.

### [medium] Member entries say "someone" / "a group" because payloads carry only ids
- Where: apps/web/src/server/features/Groups/membersService.ts:36,66 (payload `{userId}` only), Groups/groupsService.ts:65 (`{changes}`, no name), Groups/coverService.ts:26; rendering in packages/core/src/activity.ts activityText
- Trigger: A removes B (or B leaves, or deletes their account) from "Trip". Other members resolve B's name only from their current groups' member lists, and B is no longer in Trip. For B, or for anyone viewing a since-deleted group, `useGroups()` has no such group.
- Impact: "A removed someone from Trip" (the normal case unless B shares another group with the viewer); B sees "A removed you from a group"; old entries of a deleted or left group read "A updated the group a group", and expense lines lose "in Trip". History is unreadable exactly when it matters.
- Confidence: high
- Fix idea: Join group name and target user name in listActivity (or snapshot `memberName`/`groupName` in the payload, which activityText already reads, and add it to the account-deletion scrub).

### [medium] Web dashboard "Recent activity" never resolves member names
- Where: apps/web/src/components/DashboardRail.tsx:65 (`activityText(a, me.id, groupName)` with no `userName`)
- Trigger: A adds or removes B (not the viewer) in a shared group; open the dashboard on a wide screen.
- Impact: Rail shows "A added someone to Trip" while /activity shows B's name.
- Confidence: high
- Fix idea: Pass the same `userName` lookup ActivityView builds (or fix server-side per the previous item).

### [low] Leaving a group reads as "removed someone / removed you"
- Where: packages/core/src/activity.ts, `case "member_removed"` (no `uid === actor.id` branch, unlike `member_added`)
- Trigger: A leaves "Trip" (payload.userId equals actor).
- Impact: Others see "A removed someone from Trip"; A sees "You removed you from a group".
- Confidence: high
- Fix idea: `uid === a.actor.id ? \`${who} left ${theGroup}\``.

### [low] Friend entries address the recipient in the third person
- Where: packages/core/src/activity.ts `friend_added` / `friend_removed`; apps/web/src/server/features/Friends/friendsService.ts:38,88
- Trigger: A adds Bob; Bob opens Activity. Or A removes Bob.
- Impact: Bob reads "A added Bob as a friend" (his own name) and "A removed a friend" (not that it was him).
- Confidence: high
- Fix idea: When `payload.userId === meId`, render "added you as a friend" / "removed you as a friend".

### [low] Edit effect says "You get back X more" when your debt only shrank
- Where: apps/web/src/server/features/Activity/activityService.ts:13 (net - prev) with packages/core/src/activity.ts activityEffect (`more`)
- Trigger: B owes 100 on an expense; it is edited so B owes 50. Delta is +50.
- Impact: B's feed says "You get back ₹50 more" although B is owed nothing. The reverse case (B is owed less) says "You owe ₹50 more".
- Confidence: high
- Fix idea: Word edit deltas neutrally ("Your balance +₹50"), or use the sign of the new net to pick "You owe ₹50 less".

### [low] Restore is offered where it can only fail, and the reason is hidden
- Where: apps/web/src/views/ActivityView.tsx:59,96 and apps/mobile/src/features/activity/ActivityScreen.tsx (`restorable` from core `restorableIds` only)
- Trigger: Delete a group expense, then delete the group (or leave it; or a participant leaves). Tap Restore on the old "deleted" entry. A removed member with no share also never receives the later `expense_restored` entry, so keeps seeing Restore.
- Impact: Server returns 404/422 every time; the toast says "Couldn't restore it. Try again." and the button stays.
- Confidence: high
- Fix idea: Toast the server message (and say it can't be restored on 404); optionally return a `canRestore` flag from the feed.

### [low] Deleted comment text stays in the author's own feed
- Where: packages/api-client/src/react/mutations.ts `deleteComment` (invalidates only `keys.expenses()`); server logs no activity for it, so no ping either
- Trigger: Delete your comment, open Activity (staleTime Infinity, persisted cache).
- Impact: The scrubbed text is still shown ("You commented on ...: “...”") until an unrelated ping or app restart.
- Confidence: high
- Fix idea: Add `keys.activity()` to deleteComment's invalidation.

### [low] Mobile: restoring a second entry drops the first one's toast and spinner
- Where: apps/mobile/src/features/activity/ActivityScreen.tsx (one shared `useRestoreExpense`, per-call `mutate` callbacks)
- Trigger: Tap Restore on A, then on B before A returns. React Query runs per-call callbacks only for the latest `mutate`.
- Impact: A's success or failure is never reported, and A's button is re-enabled while still in flight.
- Confidence: high
- Fix idea: Put each row's Restore in its own component with its own mutation (as web does).

### [low] Offline Restore spins with no explanation and is lost if the app closes
- Where: packages/api-client/src/react/mutations.ts `restoreExpense`; offline.ts `QUEUED` (restore not queued; mutation networkMode is the default "online", so it pauses)
- Trigger: Offline, tap Restore in the cached feed, then close the app or tab.
- Impact: Button spins indefinitely with no offline message; the paused mutation is not persisted, so it silently never happens.
- Confidence: medium
- Fix idea: Disable Restore when `!useOnline()`, with a "You're offline" hint.

### [low] Dashboard rail shows "Nothing yet." when the activity request failed
- Where: apps/web/src/components/DashboardRail.tsx:55-58
- Trigger: First load with no cache; GET /api/activity returns 500.
- Impact: `isPending` is false and `data` undefined, so a failure looks like an empty history, with no retry.
- Confidence: high
- Fix idea: Branch on `activity.error && !activity.data`.
