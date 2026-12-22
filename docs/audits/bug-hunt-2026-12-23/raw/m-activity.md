# m-activity: Mobile Activity tab (apps/mobile/src/app/(tabs)/activity.tsx)

Full re-review (replaces the earlier partial one). `AS` = apps/mobile/src/features/activity/ActivityScreen.tsx. The two offline behaviours marked "reproduced" were run against the installed @tanstack/query-core 5.108.7 with the app's query options.

### [medium] A failed refetch or next page replaces the loaded feed with a full-screen error
- Where: AS:50
- Trigger: feed loaded or restored from cache, then a pull, live-sync ping, app refocus or `fetchNextPage` fails (server unreachable, 500, 429). TanStack keeps `data` and sets `error`; the screen tests `q.error` without checking `q.data` (`useActivity` is a plain `useInfiniteQuery`, packages/api-client/src/react/queries.ts:83).
- Impact: every loaded row and the scroll position vanish behind "Try again", even when only an older page failed. ExpenseDetailScreen keeps cached data here, and backlog A-10 lists "cached data over errors".
- Confidence: high
- Fix idea: full ErrorState only when `!q.data`; put a retry in the list footer for later-page errors.

### [medium] A failed refetch also drops the activity feed from the saved offline cache
- Where: packages/api-client/src/react/offline.ts:252
- Trigger: the feed is cached; a background refetch fails while the phone reports a connection (server down, captive portal). The query's status becomes `error`, and `shouldDehydrateQuery` persists only `status === "success"`, so the next persist writes storage without it. Kill and reopen the app.
- Impact: the previously saved feed is gone, so there is nothing to show offline. The same filter applies to every other query.
- Confidence: high (traced, not run on a device)
- Fix idea: dehydrate any query where `state.data !== undefined`.

### [medium] Offline with a filter that matches nothing loaded: fetchNextPage loops about once a second
- Where: AS:39-41
- Trigger: cached feed with `hasNextPage`, device offline, pick a chip with no match in the loaded pages (e.g. Comments). Under `offlineFirst` each attempt runs once, fails, then pauses. `isFetchingNextPage` is false while paused and `isFetchNextPageError` stays false, so `starved` flips back to true and the effect calls `fetchNextPage()` again, which cancels the paused fetch and starts another.
- Impact: endless request loop (battery, CPU) for as long as the screen is mounted offline, while the text claims "Older activity is still loading." (AS:81). Reproduced: 7 attempts in 6.5 s.
- Confidence: high
- Fix idea: add `q.fetchStatus !== "paused"` (or `useOnline()`) to `starved`, and show offline copy.

### [medium] Leaving a group reads "You removed you from a group" / "Alice removed someone from Trip"
- Where: packages/core/src/activity.ts:20 and :37
- Trigger: a member leaves a group. `removeMemberIn` logs `member_removed` with actor = `payload.userId` and no names (apps/web/src/server/features/Groups/membersService.ts:66). `member_removed` has no self case (unlike `member_added` on line 36).
- Impact: the leaver sees "You removed you from a group" (the group is no longer in `useGroups`); others see "Alice removed someone from Trip", since Alice is no longer in any member list the screen looks names up in (AS:35). The same lookup makes other removals read "removed someone".
- Confidence: high
- Fix idea: return "<who> left <group>" when `uid === a.actor.id`, and put `memberName`/`groupName` in the server payload (the client already reads them).

### [low] Pull to refresh while offline spins forever
- Where: apps/mobile/src/ui/usePullRefresh.ts:9 (used at AS:28)
- Trigger: offline, pull the list. The first attempt fails and the retry is paused, so the `refetch()` promise does not settle until the connection returns.
- Impact: the spinner never stops, and this screen has no OfflineBanner to explain it (Home, group and friend screens do). Reproduced: still `paused`, unsettled after 5 s. Affects every screen using `usePullRefresh`.
- Confidence: high
- Fix idea: stop the spinner when `onlineManager` is offline, and add `<OfflineBanner />` here.

### [low] First load offline with no cache shows the skeleton indefinitely
- Where: AS:50
- Trigger: open Activity offline with no saved feed. With `networkMode: "offlineFirst"` (offline.ts:29) the failed first attempt pauses before its retry, so `isPending` stays true.
- Impact: endless loading rows, no offline message and no retry.
- Confidence: high
- Fix idea: when `q.fetchStatus === "paused"` and there is no data, show an offline empty state.

### [low] Delete and edit rows can state the opposite of what happened to your money
- Where: packages/core/src/activity.ts:49-50 (shown via AS:63); apps/web/src/server/features/Activity/activityService.ts:14
- Trigger: (a) Alice deletes an expense on which you owed $5: your row reads "You get back $5.00", but nothing is paid back, the debt is just gone. (b) An edit lowers what you are owed from $5 to $2: the row reads "You owe $3.00 more" although you owe nothing.
- Impact: misleading money wording in the feed (web too). The "more" wording is tested as intended (display.test.ts:68-71), but not for these sign-crossing cases.
- Confidence: high on behaviour; whether it is intended is a product call
- Fix idea: word changes as balance movement, e.g. "Your balance changed by -$3.00", or "$5.00 debt removed" for deletes.

### [low] friend_added / friend_removed never say "you"
- Where: packages/core/src/activity.ts:38-39
- Trigger: Alice adds or removes Bob; Bob opens Activity (`visibleTo` includes him, friendsService.ts:38 and :88).
- Impact: Bob reads "Alice added Bob as a friend" (his own name in the third person) and "Alice removed a friend" (no hint it was him).
- Confidence: high
- Fix idea: use "you" when `payload.userId === meId`.

### [low] Restoring a second expense while the first is in flight drops the first's feedback
- Where: AS:30 and AS:73-74
- Trigger: tap Restore on row A, then row B before A finishes. One `useMutation` observer is shared (mutations.ts:137).
- Impact: A's spinner stops, its button is tappable again, and its per-call `onSuccess`/`onError` never fire, so a failed A is silent.
- Confidence: high (TanStack only runs `mutate` callbacks for the latest call)
- Fix idea: move `useRestoreExpense` into a per-row component.

### [low] A rejected restore hides the reason and tells you to try again
- Where: AS:74
- Trigger: restore an expense whose participant has since left the group or friendship. The server answers 422 with an explanation (apps/web/src/server/features/Expenses/lifecycle.ts:24-30).
- Impact: toast says "Couldn't restore it. Try again."; retrying can never succeed and the user is not told why.
- Confidence: high
- Fix idea: `onError: (e) => toast(errorMessage(e)!)`.

### [low] Restore offline spins with no message and is lost if the app closes
- Where: AS:73-74; offline.ts:34 (`restoreExpense` is not in `QUEUED`)
- Trigger: offline, tap Restore. The mutation uses the default `networkMode: "online"`, so it pauses.
- Impact: the button shows a spinner until reconnect, with no "saved offline" notice and no entry in any pending list; killing the app discards it silently.
- Confidence: high
- Fix idea: disable Restore when offline, or add it to the queue.

### [low] Next-page spinner is hidden behind the floating tab bar
- Where: AS:84
- Trigger: scroll to the end while more pages load. The 120 px footer spacer is swapped for a ~52 px spinner; the tab bar (apps/mobile/src/ui/TabBar.tsx:20,50: absolute, 64 px high, 12 px up) covers that area.
- Impact: no visible loading indicator, and the list jumps as the footer shrinks and grows.
- Confidence: high from the layout numbers (not seen on a device)
- Fix idea: keep the 120 px footer and put the spinner inside it.

### [low] Pull-to-refresh spinner ignores dark mode on Android
- Where: AS:58
- Trigger: dark mode, pull the list.
- Impact: `tintColor` is iOS only, so Android shows the default spinner colours. apps/mobile/src/ui/Screen.tsx:18 sets `colors` and `progressBackgroundColor`; this control does not.
- Confidence: high
- Fix idea: add `colors={[c.text]} progressBackgroundColor={c.surface}`.
