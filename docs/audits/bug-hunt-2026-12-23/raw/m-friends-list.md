# m-friends-list: apps/mobile/src/app/friends/index.tsx (screen, components, hooks, GET /api/friends)

### [medium] Friends screen omits non-friends you have a balance with
- Where: apps/mobile/src/features/friends/FriendsScreen.tsx:13,16 (only `useFriends`); apps/web/src/server/features/Balances/balancesService.ts:13-17 and apps/web/src/views/FriendsView.tsx:44 (both add them)
- Trigger: A joins B's group by invite link (only add-by-email, add-member and import call `befriend`), B pays a group expense split with A, A opens Friends on mobile.
- Impact: B is listed on mobile Home under "Friends" and on the web Friends page, but not on the mobile Friends screen. With no explicit friends it says "No friends yet" while A owes money, and searching B's name says "No friends match".
- Confidence: high
- Fix idea: merge `useBalances().data.friends` not already in `useFriends()`, as web FriendsView does.

### [medium] Offline with no cached friends: endless skeleton, no offline message
- Where: apps/mobile/src/features/friends/FriendsScreen.tsx:34 (no OfflineBanner in this screen)
- Trigger: friends never cached (Home uses `balances`, not `friends`) or cache over a week old; device offline; open Friends. The first fetch fails, the single retry (offline.ts:30, `networkMode: "offlineFirst"` at :29) pauses while offline (query-core retryer.js:140), so `isPending` stays true with no error.
- Impact: skeleton rows until reconnect, no explanation and no retry button.
- Confidence: high (traced, not run on a device)
- Fix idea: render `<OfflineBanner />` and show an offline state when `q.fetchStatus === "paused"` with no data.

### [medium] One failed refetch removes the friends list from the offline cache
- Where: packages/api-client/src/react/offline.ts:252 (`shouldDehydrateQuery` keeps only `status === "success"`)
- Trigger: friends cached; a refetch fails (server 500, or server unreachable while NetInfo still reports connected). The query becomes `status: "error"` but keeps its data; the next persist write leaves it out. Then kill the app and reopen offline.
- Impact: the previously saved friends list is gone, giving the skeleton above. The same filter applies to every other cached query.
- Confidence: high (traced, not run)
- Fix idea: dehydrate when `q.state.data !== undefined`.

### [low] Pull-to-refresh spinner stays up while offline
- Where: apps/mobile/src/ui/usePullRefresh.ts:9 (used at FriendsScreen.tsx:14)
- Trigger: cached friends shown, device offline, pull down. The refetch pauses on its retry and the promise does not settle.
- Impact: spinner stays until the device is back online.
- Confidence: high (traced, not run)
- Fix idea: skip the spinner when `onlineManager.isOnline()` is false.

### [low] Large or multi-currency balances can squeeze the friend's name away
- Where: apps/mobile/src/features/shared/BalanceTrail.tsx:12-15; apps/mobile/src/ui/ListRow.tsx:19,28
- Trigger: narrow phone or large system font, friend with a balance such as "you are owed IDR 12,500,000.00". The trailing column has no shrink or width limit; the name column is `flex: 1` with `numberOfLines={1}`.
- Impact: the name is truncated to a few characters or nothing.
- Confidence: low (layout not rendered)
- Fix idea: give the trailing text `flexShrink: 1` or a max width, or put the words on their own line.

## Checked
FriendsScreen, BalanceTrail, format.errorMessage, CardList, ListRow, Header, Screen, Input, States, Avatar, theme (no dark-mode
problem found), usePullRefresh, queryClient/NetInfo, useFriends/useHeld, query defaults and persistence, mutation invalidation,
live sync, core display helpers and friendBalances, GET /api/friends route/handler/service, ledger, access, balances service.

This route has no "settled" toggle; that toggle is in features/home/HomeSection.tsx, which this screen does not use.
