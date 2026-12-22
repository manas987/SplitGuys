# m-groups-tab: Mobile route apps/mobile/src/app/(tabs)/groups.tsx

### [medium] Offline (or connection lost mid-request): endless skeleton with no cache, and a pull spinner that never stops
- Where: apps/mobile/src/features/groups/GroupsScreen.tsx:52 and :15; apps/mobile/src/ui/usePullRefresh.ts:9; packages/api-client/src/react/offline.ts:29-30
- Trigger: queries use `networkMode: "offlineFirst"` with one retry. Offline, the first attempt fails and the retry is paused until reconnect. (a) No cached groups: `isPending` stays true with `fetchStatus: "paused"`. (b) Pull to refresh with cached groups: the `refetch()` promise does not settle while paused, so `refreshing` stays true.
- Impact: skeleton rows forever with no "You're offline" message and no retry, or a spinner stuck until the network returns. AllExpensesScreen.tsx:23 already handles the paused state for search.
- Confidence: high (traced through the code and React Query's offlineFirst pause behaviour; not run on a device)
- Fix idea: treat `fetchStatus === "paused"` as offline (show a message when there is no data, and end the pull spinner).

### [low] Groups tab has no offline banner
- Where: apps/mobile/src/features/groups/GroupsScreen.tsx:42-53; banner is apps/mobile/src/ui/SyncStatus.tsx:9
- Trigger: go offline with cached groups, optionally add an expense (queued), open the Groups tab.
- Impact: old balances and "settled up" look current, with no sign of being offline or of unsynced writes. Home, group detail and friend detail all render `OfflineBanner`; this tab does not.
- Confidence: high
- Fix idea: render `<OfflineBanner />` in the list header.

### [low] "1 members"
- Where: apps/mobile/src/features/groups/GroupsScreen.tsx:26
- Trigger: create a group without picking any friend (or everyone else leaves).
- Impact: the row reads "1 members · settled up". Web (apps/web/src/views/GroupsView.tsx:57) and mobile JoinScreen.tsx:35 handle the singular.
- Confidence: high
- Fix idea: `member${n === 1 ? "" : "s"}`.

### [low] A failed background refetch puts a large error block above a good cached list
- Where: apps/mobile/src/features/groups/GroupsScreen.tsx:52
- Trigger: groups are cached, the phone is online, and a refetch (app resume, live ping, pull) fails twice with a 500, timeout or unreachable API.
- Impact: "Can't reach the server" and a "Try again" button push the still-valid rows down, even when the user did not ask for a refresh. Rows are still shown, so no data is hidden.
- Confidence: high
- Fix idea: `q.error && !q.data`, as AllExpensesScreen.tsx:29 does (or use a small inline notice).

### [low] Cover thumbnail has no fallback
- Where: apps/mobile/src/features/shared/AuthImage.tsx:10-14; apps/mobile/src/features/groups/GroupsScreen.tsx:27
- Trigger: a group with a cover whose image is not in expo-image's cache while offline, or whose request fails.
- Impact: a blank 48px slot instead of the letter avatar. Also, until the token is read from SecureStore the slot is not rendered at all, so the row title shifts.
- Confidence: medium
- Fix idea: fall back to `<Avatar>` via `onError`, and reserve the box while headers load.

## Checked, nothing found
- GET /api/groups: scoped to the caller's membership, deleted groups excluded, members expose only id/name/status; cover GET is members only.
- Money: balances are bigint from SQL to the wire; multiple currencies are listed separately; filters and colours use the sign correctly.
- Cache: create, join, leave, delete, restore, import and money writes all invalidate `groups`; live-sync pings refetch it.
- Filters, filtered and true empty states, row navigation, dark-mode colours, tab bar labels.

## Noted, not counted
listGroups runs about 4 queries per group and loads each group's whole ledger (groupsService.ts:16-22). The code marks this as a
deliberate limit; with many groups and a 5-connection pool it would be the first thing to slow down.
