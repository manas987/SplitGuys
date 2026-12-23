# Offline and live sync

> How both apps work without a connection (persisted React Query cache, paused write queue, pending rows) and stay fresh (Ably pings). Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `packages/api-client/src/react/offline.ts` | `queryDefaults`, `QUEUED`, `withId`, `queuedOptions`, `registerQueue`, `send`, `useCreateExpense`… (`useQueued`), `pendingWrite`, `usePendingWrites`, `retryWrite`, `dismissWrite`, `persistOptions`, `useOnline`, `onRestored` |
| `packages/api-client/src/react/pending.ts` | `pendingExpense`, `useWithPending` → `applyPending` (unconfirmed adds/edits/deletes shown in lists) |
| `packages/api-client/src/react/queries.ts` | `useHydrated`, `useHeld` (hydration guard) |
| `packages/api-client/src/react/sync.ts` | `startLiveSync`, `useLiveSync` (Ably) |
| `apps/web/src/server/realtime/ably.ts` | `realtimeToken` (JWT), `notify` (REST batch publish) |
| `apps/web/src/server/features/shared/activity.ts` | `logActivity` → `notify(visibleTo)` |
| `apps/web/src/server/features/shared/idempotent.ts` | `alreadyCreated` (client-id creates) |
| `apps/web/src/app/providers.tsx` | web QueryClient + localStorage persister + service worker |
| `apps/web/public/sw.js` | offline app shell (never caches `/api`) |
| `apps/web/src/components/AppShell.tsx:52` | web `useLiveSync` |
| `apps/web/src/components/OfflineBanner.tsx`, `PendingWrites.tsx`, `ExpenseList.tsx` | web offline UI |
| `apps/mobile/src/state/queryClient.ts` | AsyncStorage persister, NetInfo → onlineManager, AppState → focusManager, `crypto.randomUUID` polyfill |
| `apps/mobile/src/app/_layout.tsx` | `PersistQueryClientProvider`, `registerQueue`, `<LiveSync/>` |
| `apps/mobile/src/ui/SyncStatus.tsx`, `features/expenses/ExpenseRow.tsx` | mobile offline UI |

## How it works
### Reads
1. `queryDefaults` (`offline.ts:21`): `staleTime: Infinity`, `gcTime` 1 week, `networkMode: "offlineFirst"`, `refetchOnWindowFocus` and `refetchOnReconnect: "always"`, retry once unless a 4xx `ApiError`.
2. `persistOptions(storage)` (`offline.ts`): async persister under key `splitguys-cache`, `maxAge` 1 week, `buster: CACHE_VERSION` (`"1"`). Dehydrated: `success` queries, and queueable mutations still `pending` (paused offline, or retrying because the server is unreachable) or `error` (so they can be retried). Its `restoreClient` wrapper drops only the *queries* on a version bump or after a week away (never queued writes), and marks restored `pending` writes paused so `onRestored` resumes them (same client id, no duplicate). Web storage = `localStorage` (undefined during SSR); mobile = AsyncStorage.
3. After restore, `onRestored(qc)` resumes paused mutations and invalidates every query (the "pull on start").

### Writes (the queue)
1. Queueable: `createExpense`, `updateExpense`, `deleteExpense`, `createPayment`, `createComment` (`QUEUED`, `offline.ts`). Everything else is a plain `useMutation` (`mutations.ts`).
2. `withId` gives creates a client uuid before anything pauses, so a replay hits the server's idempotent path (`alreadyCreated`: same id + same owner → return existing; other owner → 409 `ID_TAKEN`).
3. `queuedOptions`: `mutationKey: [name]`, `scope: { id: "sync" }` → one serial lane, so a comment on an offline-created expense waits for it. `gcTime: Infinity`, so a failed write stays (and is persisted) until retried or dismissed. Retries: `NetworkError` up to 12 times (a timeout counts: the client aborts a request after 30 s, uploads 120 s), 429 (honouring `Retry-After`), 502/503/504 up to 4 times; never a real 4xx/500.
4. `registerQueue(qc, api)` sets mutation defaults per key, so writes restored from storage after a restart know their `mutationFn`. Both apps call it once at startup.
5. Hooks from `useQueued`: `mutateAsync` (online → waits for server; offline → `send()` resolves `null` at once), `mutate`, and `fire(v)` (never waits; the form closes and the row shows as pending). Web `AddExpenseModal`, `SettleUpModal` and mobile `ExpenseFormScreen`, `SettleScreen` use `fire`.
6. On success the write is confirmed at once; then (not awaited, so a dropped connection mid-refetch can't keep it pending) its `after` invalidates `expenses`, `balances`, `groups`, `friends`, `activity` (`mutations.ts` `money`).

Retries: network errors, 429 and 500/502-504 (bounded). 4xx is final and stays listed as failed. A stale edit (409 `STALE_EDIT`) also refetches and is toasted (`watchConflicts`); my own queued edits of one expense are rebased on each other's result.

### Pending rows
- `useWithPending(saved, {groupId?|friendId?})` (`pending.ts:59`) merges unconfirmed writes into a list: adds rebuilt with `computeShares` (same maths as the server) and inserted by date, edits shown with new values, deletes shown as deleted. Each carries `pendingKey` and `failed` if the server rejected it. Edits and deletes of a still-pending add apply to that add's row (`applyPending`).
- `usePendingWrites` describes queued deletes and comments with the expense's description, `groupId` and people, looked up by `cachedExpense(qc)` in cached expense lists/details or a pending create, so they list under the right group and friend.
- `usePendingWrites` lists queued writes; both apps only show `comment` ones in the "Saving… / Waiting to sync" box (`PendingWrites.tsx:39`, `SyncStatus.tsx:50`); the rest show in place.
- Settle up takes queued payments off their debt (core `minusPending`) so one debt can't be paid twice offline, except failed ones and ones whose id the group/friend detail lists in `recordedPaymentIds`. The server read those before the balances, so they're already counted: a payment whose reply was lost isn't counted twice (B-116).
- Tapping a failed row calls `retryWrite(qc, key)`: same variables, so the same client id (web `ExpenseList.tsx`, mobile `ExpenseRow.tsx`). Dismissing lives in the "Waiting to sync" box (`dismissWrite`).
- Forms use one client id per form (`draftId`), so a double tap or a re-save sends the same create; mobile also guards with a `sent` ref.
- Writes replayed while the session had expired fail with 401; when the same user signs back in, `signedIn` re-sends them (same ids). A different user's sign-in clears them.
- `ApiError.message` is enumerable so a failed row keeps its reason after a restart.
- Web `OfflineBanner` shows when `useOnline()` is false.

### Hydration guard (web SSR)
- `useHydrated()` = `useSyncExternalStore` returning false on the server and during hydration, true after (always true on React Native).
- `useHeld(opts)` swaps the query key for `["__hydrating", …]` with `enabled: false` while hydrating, so the first client render matches the server ("pending") even if the cache was already restored. Every `use*` query hook wraps its options in `useHeld`; `usePendingWrites` returns `[]` while hydrating.

### Live sync
1. Server: every `logActivity` inserts the row and calls `notify(users)` (`shared/activity.ts`). `notify` runs after the response via `bg.after` and POSTs one batch to `https://rest.ably.io/messages` on channels `user:<id>` with event `changed`, using a 60 s server JWT. No `ABLY_API_KEY` → no-op.
2. `GET /api/realtime/token` → Ably JWT (HS256, `kid` = key name) for my own channel, subscribe-only, 1 h; 503 `REALTIME_OFF` without a key.
3. Client `startLiveSync` (`sync.ts:12`): Ably client with `authCallback` → token endpoint; only `REALTIME_OFF` / 401 is reported as 403 so Ably stops retrying (a proxy 503/403 retries). A ping, a re-connect, or a first connect that comes more than 5 s after start triggers `qc.invalidateQueries()` (all but `fx`) debounced 300 ms.
4. Mounted once while signed in: web `AppShell`, mobile `<LiveSync/>` in `app/_layout.tsx`.

## Rules and invariants
- Never create a queued expense/payment/comment without a client id; `withId` does it, callers must not bypass `send`/`useQueued`.
- Queued writes run serially in scope `sync`; don't give a queueable mutation a different scope.
- Pings carry no data; correctness comes from refetching. Missing a ping costs only freshness (focus/reconnect refetch is the safety net).
- `/api` responses are never cached by the service worker (`public/sw.js`).
- Logout and account deletion call `qc.clear()` (sign-out warns when writes are still waiting). Sign-in (`mutations.ts` `signedIn`) clears queries; it keeps queued writes only when the same user signs back in (e.g. after a 401), never for someone else. A mobile 401 signs out without clearing the cache (`signOut(undefined, true)`).

## Tests
`packages/api-client/src/react/offline.test.ts`, `pending.test.ts`, `sync.test.ts`, `mutations.test.ts`, `queries.test.ts`; server `features/shared/sync.test.ts` (idempotent creates, pings); `server/realtime/ably.test.ts`; web `components/OfflineSync.test.tsx`, `lib/hydration.test.tsx`. E2E: `e2e/journeys.e2e.ts` (add offline → saving row → online → synced).

## Gotchas
- Mobile needs the `crypto.randomUUID` polyfill (`state/queryClient.ts`), Hermes lacks it.
- Comment delete, receipt changes and profile edits log no activity, so they ping nobody (`ponytail:` in `shared/activity.ts`).

## Known issues
None.
