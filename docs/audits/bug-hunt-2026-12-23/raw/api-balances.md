# api-balances: GET /api/balances (apps/web/src/app/api/balances/route.ts)

### [high] A fully settled simplified group still shows debts in /balances, and they can be paid a second time
- Where: apps/web/src/server/features/Balances/balancesService.ts:11 and :19-28 (friends and totals come from per-expense pairwise debts via Friends/friendsService.ts `balancesWith`); apps/web/src/server/features/Payments/paymentsService.ts:58-64 (`requireOwed` accepts the direct debt too)
- Trigger: simplify_debts on. B pays 10 for A, C pays 10 for B (A owes B, B owes C). A settles the suggested A to C payment of 10. Verified with core: every member net is zero and `simplifiedDebts` is empty, but `friendBalances(A)` = { B: -10, C: +10 }.
- Impact: the group page says settled, while the dashboard shows "you owe B $10" and "C owes you $10", with totals owedToMe 10 and iOwe 10, and the web rail offers "Settle" for B. Paying it passes `requireOwed` (A to B is still in `originalDebts`), so real money is paid twice and the group becomes unbalanced again. Removing B or C as a friend is also blocked with BALANCE_NOT_ZERO.
- Note: docs/architecture/money-and-splits.md says friend balances may differ from a simplified list "by design". It does not cover debts that survive a full settle-up and accept a second payment.
- Confidence: high
- Fix idea: in the friend ledger, drop (or use simplified debts for) each group and currency whose member nets are all zero, or use simplified debts for every group with simplify on; apply the same rule in `requireOwed`.

### [medium] Mobile Home replaces cached balances with a full error state when a background refetch fails
- Where: apps/mobile/src/features/home/HomeScreen.tsx:29 (same pattern on web: apps/web/src/views/DashboardView.tsx:100, hero only)
- Trigger: balances are cached, the device reports online, and the refetch fails (server 500, server unreachable, captive portal). React Query keeps `data` and also sets `error`; the screen checks `q.error` before `q.data`.
- Impact: all cached totals, groups and friends disappear behind "Can't reach the server". Backlog A-10 lists "cached data over errors" as fixed, but Home does not do it.
- Confidence: high
- Fix idea: show ErrorState only when `!q.data`.

### [low] Web dashboard "Settle up" opens an endless skeleton when /balances fails
- Where: apps/web/src/components/SettleUpModal.tsx:54 (`!balances.data` counts as loading, no error branch); apps/web/src/views/DashboardView.tsx:80 and :92 (button stays enabled with no data)
- Trigger: GET /api/balances fails (500, or 401/429 and so on) with nothing cached, then the user clicks Settle up on the dashboard.
- Impact: the dialog shows skeletons forever, with no message and no retry.
- Confidence: high
- Fix idea: render ErrorState with `balances.refetch` when `balances.error && !balances.data`.

### [low] /balances sorts people by UTF-16 code units, unlike every other list
- Where: apps/web/src/server/features/Balances/balancesService.ts:15-17
- Trigger: friends named "bob", "Carol", "Émile" and "Zed".
- Impact: the dashboard, sidebar and mobile Home order them Carol, Zed, bob, Émile. /api/friends and /api/groups use the database `ORDER BY name` collation, so the Friends screen shows a different order.
- Confidence: high for the code-unit order; medium that the database collation differs (depends on the database locale)
- Fix idea: sort with `a.user.name.localeCompare(b.user.name) || a.user.id.localeCompare(b.user.id)`.
