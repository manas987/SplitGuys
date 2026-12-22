# m-home: Mobile Home route (apps/mobile/src/app/(tabs)/index.tsx)

Static trace only; nothing was run on a device. Paths are relative to the repo root.

### [high] A long list in one Home section crushes the other section
- Where: apps/mobile/src/features/home/HomeSection.tsx:53 and :55 (`flexShrink: 1` on both the wrapper and the card); apps/mobile/src/features/home/HomeScreen.tsx:37-39
- Trigger: 2 groups and 30 friends (or the reverse). Yoga shrinks siblings in proportion to flexShrink x content height, so both sections give up the same fraction. With about 400px free, 150px of groups beside 1900px of friends is cut to roughly 30px.
- Impact: the short section is reduced to a sliver, its rows barely visible or tappable, although they would fit whole.
- Confidence: medium (follows from Yoga's flex-shrink rule; not rendered)
- Fix idea: give each section a fair floor (e.g. a minHeight of min(rows, 3) x row height), or scroll the whole screen as one list.

### [medium] A failed refetch replaces already-loaded Home with a full error screen
- Where: apps/mobile/src/features/home/HomeScreen.tsx:29
- Trigger: balances are cached, the phone has a network, and the API is unreachable or returns 5xx on the start-up, focus, live-sync or pull refetch (packages/api-client/src/react/offline.ts:21-31). `useBalances` is a plain `useQuery` (queries.ts), so `data` is kept while `error` is set.
- Impact: hero, groups and friends vanish behind ErrorState although valid data exists.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [medium] Several currencies without a usable FX rate push the lists off screen
- Where: apps/mobile/src/features/home/HomeScreen.tsx:21 (`Screen scroll={false}`, a plain View at apps/mobile/src/ui/Screen.tsx:26); HomeHero.tsx:34-55
- Trigger: balances in 3 or more currencies while FX is unavailable, or any one of them has no rate (`combineTotals` then returns null, packages/core/src/fx.ts:38). Each currency renders its own title, amount and two tiles.
- Impact: the unscrollable hero takes most or all of the height; the section cards shrink to nothing and cannot be reached.
- Confidence: medium (layout not rendered)
- Fix idea: one compact line per currency, or let Home scroll in that case.

### [low] Hero says "you are all settled" while money is owed both ways
- Where: apps/mobile/src/features/home/HomeHero.tsx:36 (tiles at :46-51)
- Trigger: same currency, you owe one person 10 and another owes you 10. `totals()` (packages/core/src/balances.ts:63) gives net 0 with both sides non-zero, and HomeHero.tsx:13 keeps that row.
- Impact: "all settled" sits directly above "You owe $10.00 / Owed to you $10.00".
- Confidence: high
- Fix idea: when net is 0 but iOwe is non-zero, say "even overall".

### [low] Offline with no cached balances: endless skeleton under "Showing saved data"
- Where: apps/mobile/src/features/home/HomeScreen.tsx:29; packages/api-client/src/react/offline.ts (`restoreClient` drops queries after a week); apps/mobile/src/ui/SyncStatus.tsx:14
- Trigger: open the app offline after more than 7 days away (or after a cache version bump). With `offlineFirst` the fetch fails once and the retry pauses, so `isPending` stays true.
- Impact: skeleton rows indefinitely, while the banner claims saved data is being shown.
- Confidence: medium
- Fix idea: when `q.isPending && q.fetchStatus === "paused"`, show "Connect to load your balances".

## Checked, nothing found
HomeHero single/combined currency handling (`combineTotals` returns null below 2 currencies, so no false "≈"), bigint use, BalanceTrail, dark-mode colours, section settled toggle and empty states, live-sync and focus refetch, sign-out cache clearing, `GET /api/balances` auth and scoping, ledger soft-delete filtering, no emails exposed, FX cache and failure handling. Pending expense rows not appearing on Home matches docs/architecture/offline-and-sync.md.
