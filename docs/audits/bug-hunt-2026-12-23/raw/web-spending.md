# web-spending: /spending page (SpendingView, SpendingCharts, core spending/fx, useSpending/useFx, GET /api/me/spending)

### [medium] A failed background refetch replaces the cached Spending page with an error, and drops it from the offline cache
- Where: apps/web/src/views/SpendingView.tsx:53 (`: q.error ? <ErrorState ...>` is checked without looking at `q.data`); packages/api-client/src/react/offline.ts (`shouldDehydrateQuery` keeps only `status === "success"`)
- Trigger: Spending has loaded once. A later refetch (window focus, live-sync ping, app start) fails after its one retry, e.g. API 503 or a flaky connection while `navigator.onLine` is still true. `/me/spending` is fetched page by page, so one failed page fails the whole query.
- Impact: "Something went wrong" hides perfectly good cached data. The errored query is also left out of the next persisted snapshot, so a reload while offline has no spending data. This contradicts the offline-first rule that reads come from the cache.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data` (and persist queries that still hold data).

### [low] Offline with nothing cached, the page is a skeleton forever (also when only exchange rates are missing)
- Where: apps/web/src/views/SpendingView.tsx:52; packages/api-client/src/react/offline.ts `queryDefaults` (`networkMode: "offlineFirst"`)
- Trigger: offline, no cached spending (first visit): the first fetch fails, the retry pauses, `isPending` stays true. Same if spending is cached but `fx` is not and some row is in a foreign currency (`fx.isPending && rows.some(...)`).
- Impact: endless loading with no offline message; in the second case even the same-currency figures already on the device are not shown.
- Confidence: medium
- Fix idea: treat `fetchStatus === "paused"` as offline (show a message, or render with `rates = {}` and the "not included" note).

### [low] A group/category filter whose value disappears from the data stays applied behind a blank dropdown
- Where: apps/web/src/views/SpendingView.tsx:25-26, 31-32, 43-49
- Trigger: select group G (or category C); a refetch removes its last row (group deleted by another member, expense deleted or recategorised in the overlay or elsewhere).
- Impact: the Radix select has a value with no matching item, so the trigger renders empty, and the page says "Nothing spent here" with no visible filter to explain it.
- Confidence: high
- Fix idea: derive the effective value: `groups.some(([id]) => id === group) || group === NON_GROUP ? group : ""` (same for category).

### [low] "This month" / "Last month" stay on the old month after midnight
- Where: apps/web/src/views/SpendingView.tsx:33-34 (`todayIso()` is evaluated inside `useMemo` whose deps do not include the date)
- Trigger: leave the tab open over a month boundary; the focus refetch returns identical data (structural sharing keeps the same `rows` reference), so the memo is not recomputed.
- Impact: "This month" still shows the previous month until the user changes a filter or data changes.
- Confidence: high
- Fix idea: compute `const today = todayIso()` in the render body and add it to the deps.

### [low] "By category" silently drops everything after the 8th category
- Where: apps/web/src/views/SpendingView.tsx:81 (`s.byCategory.slice(0, 8)`)
- Trigger: spending in 9 or more categories for the chosen period (easy with "All time"; there are 40+ categories).
- Impact: the remaining categories and their money vanish from the breakdown; the bars and percentages do not add up to the total and nothing says so. "By group" is not capped.
- Confidence: high
- Fix idea: add an "Everything else" row summing `byCategory.slice(8)`.

### [low] "By month" shows only the last 12 months with data range, so a future-dated expense can push all real spending off the chart
- Where: apps/web/src/components/SpendingCharts.tsx:44 (`months.slice(-12)`); packages/core/src/spending.ts gap fill (first to last month); packages/validator/src/common.ts:27 (dates up to 9999 accepted)
- Trigger: "All time" with more than 12 months of history: older months are not shown and nothing says the chart is partial. One mistyped date such as 2036-10-01: gap filling extends to 2036 and the chart is 11 empty months plus that one bar.
- Impact: chart disagrees with the total above it; with the typo, real history is invisible.
- Confidence: high
- Fix idea: label it "Last 12 months" when truncated and window it to end at the current month.

### [low] Long group names are cut off without an ellipsis in the "By group" bars
- Where: apps/web/src/components/SpendingCharts.tsx:23 (`flex ... truncate` on the wrapper; the group name is a bare text child)
- Trigger: a group name longer than the card, especially on a phone.
- Impact: text is hard-clipped mid-letter (`text-overflow` does not apply to a flex container's anonymous text item).
- Confidence: medium
- Fix idea: wrap the string label in `<span className="truncate">`.
