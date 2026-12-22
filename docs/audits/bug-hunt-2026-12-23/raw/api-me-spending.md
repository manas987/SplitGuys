# api-me-spending: GET /api/me/spending, its client query, and the web/mobile Spending screens

The server query itself is sound (my owed share only, payments, deleted expenses and deleted groups excluded, keyset on (date,id), bigint as strings). The findings are in the consumers of the route.

### [medium] A failed background refetch replaces cached spending with a full error screen and drops it from the offline cache
- Where: apps/web/src/views/SpendingView.tsx:50; apps/mobile/src/features/spending/SpendingScreen.tsx:41; packages/api-client/src/react/offline.ts:252
- Trigger: spending has loaded once. A later refetch (app start, live-sync ping, pull-to-refresh, focus) fails twice while the device counts as online, e.g. a server 500 or flaky network, or any one of the sequential pages failing for a user with more than 500 rows. React Query keeps `data` but sets `status: "error"`, and both screens test `q.error` before looking at data.
- Impact: the numbers already on the device are hidden behind "Something went wrong". Also, `shouldDehydrateQuery` keeps only `status === "success"`, so the next persist write removes spending from disk, and a later offline start has nothing, contrary to "works offline". The same persist rule and `q.error ?` pattern affect other screens.
- Confidence: high for the hidden data (traced); medium for the disk eviction (follows from React Query v5 status semantics, not run)
- Fix idea: show the error only when `q.error && !q.data`, and dehydrate any query with `state.data !== undefined`.

### [low] Mobile shows a partial total while exchange rates are still loading
- Where: apps/mobile/src/features/spending/SpendingScreen.tsx:42-55 (web guards this at apps/web/src/views/SpendingView.tsx:49)
- Trigger: first visit (no cached fx), rows in both the default currency and another one, spending resolves before fx. `count > 0`, so the "Loading exchange rates" branch is skipped.
- Impact: "You spent", percentages, charts and biggest expenses omit the foreign rows, with "USD not included", until rates arrive, then jump.
- Confidence: high
- Fix idea: same condition as web: show `<Loading />` while `fx.isPending && rows.some((r) => r.currencyCode !== cur)`.

### [low] "By category" silently drops everything after the 8th category
- Where: apps/web/src/views/SpendingView.tsx:73; apps/mobile/src/features/spending/SpendingScreen.tsx:61
- Trigger: a period with spending in 9 or more categories (there are about 45).
- Impact: the smallest categories disappear with no "Other" row or "show all", so the listed amounts and percentages do not add up to the total. "By group" is uncapped.
- Confidence: high
- Fix idea: fold `byCategory.slice(8)` into one "Everything else" row.

### [low] A group or category filter whose value disappears stays applied
- Where: apps/web/src/views/SpendingView.tsx:20-38; apps/mobile/src/features/spending/SpendingScreen.tsx:17-29,37
- Trigger: filter by group G, then G is deleted on another device (or its last expense is deleted); live sync refetches and G's rows vanish. Same for a category.
- Impact: the list stays filtered to the missing id and shows "Nothing spent here". The web select matches no option, so it displays "All groups" / "All categories" while still filtering; mobile shows a chip labelled "Group".
- Confidence: medium (React's unmatched-select fallback to the first option is not run here)
- Fix idea: derive the effective filter: `const g = group && group !== NON_GROUP && !groups.some(([id]) => id === group) ? "" : group`.
