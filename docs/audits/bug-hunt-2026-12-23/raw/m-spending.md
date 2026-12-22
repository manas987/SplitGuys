# m-spending: Mobile route apps/mobile/src/app/spending.tsx

Full pass (redone after repo access was restored). All line numbers re-verified.

### [medium] A failed background refetch hides cached spending and drops it from offline storage
- Where: apps/mobile/src/features/spending/SpendingScreen.tsx:41 (`q.error ? <ErrorState>`); packages/api-client/src/react/offline.ts:252 (`shouldDehydrateQuery` keeps `success` only)
- Trigger: rows are loaded, then a refetch (app resume, live-sync ping, pull) ends in a 500, 429 or unreachable server. TanStack 5.108 keeps `data` but sets `status: "error"`.
- Impact: totals and charts are replaced by the error screen although the rows are in memory. The errored query is also left out of the next persisted snapshot, so a restart while still offline has no spending at all. The second part applies to every query, not just this one.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`; dehydrate any query that has data.

### [low] "This month" stays on the previous month after midnight
- Where: SpendingScreen.tsx:25-26 (`todayIso()` inside `useMemo`, today not in the dependencies)
- Trigger: leave Spending open on 31 Dec, return on 1 Jan; the refetch returns identical rows and rates, so their references do not change.
- Impact: "This month" and "Last month" keep the old ranges until a filter is changed or the screen is reopened.
- Confidence: high
- Fix idea: compute `const today = todayIso()` in render and add it to the dependencies.

### [low] Totals render before exchange rates arrive, reporting currencies as "not included"
- Where: SpendingScreen.tsx:25-26, :41-42, :51
- Trigger: rows in USD and INR, default USD, `fx` still pending (first load, or offline with no cached rates, where the retry is paused).
- Impact: a partial total with "INR not included" is shown as if final. The web view waits for rates in this case (backlog A-09); mobile does not.
- Confidence: high
- Fix idea: show Loading while `fx.isPending && rows.some(r => r.currencyCode !== cur)`, with an offline message when `fx.fetchStatus === "paused"`.

### [low] Screen does not wait for the profile, so it can total in USD for a non-USD user
- Where: SpendingScreen.tsx:21 (`me?.defaultCurrency ?? "USD"`), :41
- Trigger: spending resolves while `me` is still loading or has errored with no cached copy.
- Impact: totals are converted to and labelled USD, then jump to the real currency. Web waits (`!cur`).
- Confidence: high
- Fix idea: treat `!me` as loading.

### [low] Pull to refresh cannot recover from "Exchange rates unavailable"
- Where: SpendingScreen.tsx:15 (`usePullRefresh(q.refetch)`), :42
- Trigger: `/fx` returns 503 on a first load, then the user pulls to refresh.
- Impact: only spending refetches; rates and `me` do not, and that empty state has no retry button. Recovery waits for app resume or a live-sync reconnect.
- Confidence: high
- Fix idea: `usePullRefresh(q.refetch, fx.refetch)`.

### [low] Pull-to-refresh spinner keeps spinning when offline
- Where: SpendingScreen.tsx:15; apps/mobile/src/ui/usePullRefresh.ts:10; offline.ts:29 (`networkMode: "offlineFirst"`)
- Trigger: go offline and pull down. The first attempt fails and the retry is paused, so the `refetch()` promise does not settle until the network returns.
- Impact: endless spinner with no offline explanation (shared hook, so other screens too).
- Confidence: medium (traced through TanStack's offlineFirst behaviour, not run on a device)
- Fix idea: in usePullRefresh, stop the spinner at once when `!onlineManager.isOnline()`.

### [low] "By category" silently drops everything after the eighth category
- Where: SpendingScreen.tsx:61 (`s.byCategory.slice(0, 8)`)
- Trigger: spending in nine or more categories within the period.
- Impact: the smaller categories vanish with no "Other" row, so the bars and percentages do not add up to the total. Web does the same, so it may be intended.
- Confidence: high (behaviour), medium (that it is unwanted)
- Fix idea: fold the remainder into an "Other categories" row.

### [low] One far-future expense pushes all real months out of "All time" By month
- Where: apps/mobile/src/features/spending/SpendingCharts.tsx:40 (`months.slice(-6)`); packages/core/src/spending.ts:56-60
- Trigger: any expense shared with the user is dated by typo in 2062 (dates only need to be >= 1900); select All time.
- Impact: the chart shows the six months ending at the typo, mostly empty bars, although the total includes years of real spending.
- Confidence: high
- Fix idea: end the chart at the current month (or the last month with data not after today).

### [low] Month columns do not expose which one is selected
- Where: SpendingCharts.tsx:55
- Trigger: use the monthly chart with TalkBack and tap a month.
- Impact: selection is shown by opacity only; there is no `accessibilityState`. The pressables also lack the `testID` that docs/mobile/features.md requires of every pressable.
- Confidence: high
- Fix idea: add `accessibilityState={{ selected: i === at }}` and a `testID`.

## Checked
spending.tsx, SpendingScreen, SpendingCharts, CategoryTile, features/format, UI kit (Screen, Sheet, Chip, ListRow, Header, States, Card, Text, theme, usePullRefresh), core spending/fx/dates/categories/formatMoney, api-client queries, keys, offline, sync, mutations, pending, AuthProvider sign-out, /me/spending and /fx routes with SQL, cursor decoding and validators, their tests, and the web SpendingView for comparison. Dark mode: no problem found (theme colours throughout). Invalidation of the spending query by money and group writes: correct. Caller scoping of the SQL: correct. Not run on a device; tests not executed.
