# api-fx: GET /api/fx (route, Fx service, and the client code that consumes the rates)

No auth, money-storage or data-leak problem found on the server side. Rates are display-only.

### [medium] Mobile Spending shows a partial "You spent" total while rates are still loading
- Where: apps/mobile/src/features/spending/SpendingScreen.tsx:51-60 (web guards this at apps/web/src/views/SpendingView.tsx:50)
- Trigger: default currency INR, spending rows in INR and USD, `useSpending` resolves (or is restored) before `useFx` has any data (first load, or a cold server instance where the provider call takes up to 5 s).
- Impact: `rates = {}`, so USD rows are dropped by `summarizeSpending`; because `count > 0` the screen renders the reduced total, charts and top list with "USD not included", then jumps when rates arrive. `fx.isPending` is only checked when `count === 0`.
- Confidence: high
- Fix idea: show `<Loading />` while `fx.isPending && rows.some(r => r.currencyCode !== cur)`, as web does.

### [low] Web Spending stays on skeletons when offline with no cached rates
- Where: apps/web/src/views/SpendingView.tsx:50; packages/api-client/src/react/queries.ts:28
- Trigger: spending rows are cached with a foreign currency, but no successful fx response was ever cached (e.g. /api/fx returned 503, errors are not persisted); then go offline and open /spending. With `networkMode: "offlineFirst"` the fx retry pauses, so the query stays `pending`.
- Impact: cached spending (including same-currency rows) is hidden behind skeletons until back online.
- Confidence: medium
- Fix idea: gate on `fx.isLoading` (false when paused) instead of `fx.isPending`.

### [low] A "success" reply with empty or all-junk rates replaces the last good copy for 12 h
- Where: apps/web/src/server/features/Fx/fx.ts:30-31
- Trigger: provider answers `{result:"success", rates:{}}` (or rates whose values are all strings/zero). `!j.rates` passes `{}`, `clean` returns `{}`.
- Impact: the good cache is overwritten and every ≈ total on that instance disappears (Spending shows "Exchange rates unavailable") for 12 h, with no retry after 5 min.
- Confidence: high (code path); the provider doing this is unlikely
- Fix idea: after `clean`, throw if `!rates.USD || Object.keys(rates).length < 2`.

### [low] No failure backoff on a cold instance: every request calls the dead provider again
- Where: apps/web/src/server/features/Fx/fx.ts:34
- Trigger: instance has no cached rates and er-api is down or rate-limiting (429). Each non-concurrent GET /api/fx (clients also retry once) starts a new outbound fetch and can block up to 5 s before the 503. The 5-minute `RETRY` applies only when a cache exists.
- Impact: slow 503s and continued hammering of a free provider that is already throttling; the route has no rate limit, so any signed-in user can drive it.
- Confidence: high
- Fix idea: remember the failure time and throw the 503 immediately for `RETRY` ms.

### [low] "Converted at today's rates" is claimed for rates of any age; `updatedAt` is never used
- Where: apps/web/src/components/BalanceHero.tsx:64, apps/web/src/views/SpendingView.tsx:62, apps/mobile/src/features/home/HomeHero.tsx:56, apps/mobile/src/features/spending/SpendingScreen.tsx:57; server keeps the old copy indefinitely at fx.ts:35
- Trigger: offline for several days (persisted fx cache lives up to a week), or a long-lived server instance while the provider is down.
- Impact: ≈ totals use old rates while the UI says they are today's.
- Confidence: high
- Fix idea: show "rates from <updatedAt date>" when it is older than about 2 days.
