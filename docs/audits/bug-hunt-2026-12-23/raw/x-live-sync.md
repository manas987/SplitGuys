# x-live-sync: Live sync end to end

### [medium] A platform 503 on the token request turns live sync off for the rest of the session
- Where: packages/api-client/src/react/sync.ts:24
- Trigger: the first token fetch, or the hourly renewal, gets any 503 (not only REALTIME_OFF): a Vercel/proxy 503 during a deploy or incident (non-JSON body, mapped to ApiError status 503). It is reported to Ably as statusCode 403, which puts the connection in the terminal `failed` state.
- Impact: no more pings until a web reload, or on mobile an app kill or sign-out; the app looks live but is not.
- Confidence: medium (relies on Ably's documented 403-from-authCallback behaviour)
- Fix idea: give up only on `e.code === "REALTIME_OFF"` or 401/403.

### [medium] Moving an expense to another group does not ping or notify the old group's members
- Where: apps/web/src/server/features/Expenses/expensesService.ts:90 (with expenseWrite.ts:155-162)
- Trigger: A, B, C are in group X; an expense in X shared by A and B is edited (mobile: remove the group chip, pick group Y). `visibleTo` is the new shares, Y's members and the old share holders, so C is left out.
- Impact: C's open app keeps showing the expense in X with old group totals and simplified debts until something else refetches, and C's activity feed never records that it left.
- Confidence: high
- Fix idea: when `old.groupId !== d.groupId`, add `memberIds(c, old.groupId)` to `extra`.

### [medium] Mobile keeps showing a group you were removed from, with no sign of it
- Where: apps/mobile/src/features/groups/GroupDetailScreen.tsx:28,79 (same pattern: GroupSettingsScreen.tsx:36)
- Trigger: B has group X cached or open; A removes B; the ping refetches and gets 404, but React Query keeps the old `data` and the screen only shows the error when `data` is absent.
- Impact: B still sees name, members, balances and expenses as if current; actions fail with "Not found". Web shows NotFound (GroupView.tsx:34).
- Confidence: high
- Fix idea: if `g.error` is a 404, show the not-found/error state even when cached data exists.

### [low] A deleted comment's text stays in the deleter's own Activity feed
- Where: packages/api-client/src/react/mutations.ts:93
- Trigger: comment, open Activity, delete the comment. The server scrubs `payload.content`, but `deleteComment` invalidates only `["expenses"]` and no ping is sent.
- Impact: the feed (staleTime Infinity, persisted) keeps quoting the deleted text until another ping, focus or restart. Other users' stale feeds are the documented no-ping shortcut; the missing local invalidation is not.
- Confidence: high
- Fix idea: `invalidate(keys.expenses(), keys.activity())`.

### [low] Deleting an account does not ping friends who share no group with you
- Where: apps/web/src/server/features/Me/deleteAccount.ts:41
- Trigger: A and B are friends with only non-group, settled history (or none); A deletes the account. Friendships are deleted with no activity or notify.
- Impact: B's friends list shows A, with the old name, until B's app refetches for another reason.
- Confidence: high
- Fix idea: collect friend ids before the DELETE and `notify` them after commit.

### [low] A ping during a query's first fetch is swallowed
- Where: packages/api-client/src/react/sync.ts:17
- Trigger: a screen's first load is in flight (no data yet) when a change commits and pings. TanStack Query only cancels and restarts fetches that already have data; otherwise it reuses the in-flight request, which may have read before the commit, and its success clears the invalidated flag.
- Impact: the screen stays stale (staleTime Infinity) until the next ping, focus or reconnect.
- Confidence: medium
- Fix idea: call `qc.cancelQueries` with the same predicate before invalidating.

### [low] The first Ably connect never catches up, however late it happens
- Where: packages/api-client/src/react/sync.ts:29-30
- Trigger: the start-up refetch finishes, but the first socket connect succeeds much later (Ably blocked or unreachable while the API works); changes made in between had no subscriber.
- Impact: those changes are not shown until another ping or focus/reconnect.
- Confidence: medium
- Fix idea: skip the first refetch only if the connect happens within a few seconds of start, or always refetch.

## Checked, no finding
Token scope (own channel, subscribe-only, 1 h), token route auth, publish after commit only (withTx/afterCommit), publish failures contained, removed members pinged once on removal and not afterwards (except as share holders), malformed/missing key handling, fx excluded from invalidation, socket closed on sign-out/unmount. Receipt and profile-edit pings being absent is documented as deliberate. No tests were run; findings come from reading the code.
