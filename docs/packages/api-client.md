# @repo/api-client

> Platform-neutral fetch client for the REST API plus the React Query layer (queries, mutations, offline queue, pending rows, live sync) shared by web and mobile. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `packages/api-client/src/index.ts` | exports client, errors, endpoints, keys, response types |
| `src/client.ts` | `createClient`: fetch wrapper, `/api` prefix, Bearer or cookie, error mapping |
| `src/errors.ts` | `ApiError`, `NetworkError`, `isApiError` |
| `src/endpoints.ts` | `createApi`: one typed function per endpoint; input types |
| `src/keys.ts` | query keys |
| `src/react/index.ts` | exports `ApiProvider`, `useApi`, queries, mutations, offline, sync, pending |
| `src/react/ApiProvider.tsx` | context for the `Api` instance |
| `src/react/queries.ts` | query option factories, `use*` hooks, `useHydrated`, `useHeld` |
| `src/react/mutations.ts` | mutation definitions + cache invalidation, `use*` hooks |
| `src/react/offline.ts` | offline queue, persistence options |
| `src/react/pending.ts` | unconfirmed writes rendered as rows |
| `src/react/sync.ts` | Ably live sync |
| `src/testUtils.ts` | test helpers |

Imports: `@repo/api-client` (non-React), `@repo/api-client/react`. Peer deps: `@tanstack/react-query`, `react`.

## How it works
`createApi({baseUrl, credentials?, getToken?, onToken?, onUnauthorized?, fetch?})` → `request(method, path, {body, query, signal})`:
1. Prefix `/api`; JSON body sets `Content-Type`; `FormData` passes through (multipart).
2. `getToken()` → `Authorization: Bearer` (mobile); web passes `credentials: "include"` and `baseUrl: ""`.
3. fetch throws → `NetworkError` (AbortError re-thrown). Non-2xx → `ApiError(status, code, message, details, retryAfterSec)` from the `{error}` body (unparsable → code `INTERNAL`); `UNAUTHENTICATED` calls `onUnauthorized(tokenSent)` with the token the request carried. `auth.verify` awaits `onToken(token)` before resolving, so writes resent on sign-in carry the new token.
4. 204 → undefined; else `JSON.parse(text)`. Money stays as strings.

Offline queue and live sync: see [../architecture/offline-and-sync.md](../architecture/offline-and-sync.md).

## API / interface
### Client (`client.ts`, `errors.ts`)
- `createClient(opts)` → `{request, url}`; types `Client`, `ClientOptions`, `Method`, `Query`, `RequestOptions`.
- `ApiError {status, code, details?, retryAfterSec?}`; `NetworkError`; `isApiError(e, code?)`.

### Endpoints (`endpoints.ts`, `createApi`)
- `auth.start`, `auth.verify`, `auth.logout`
- `me.get`, `me.spending`, `me.update`, `me.delete`
- `friends.list`, `friends.add`, `friends.get`, `friends.remove`
- `groups.list`, `create`, `get`, `update`, `remove`, `restore`, `addMember`, `removeMember`, `invite(groupId, reset)` (POST, or PATCH when reset)
- `invites.preview(code)`, `invites.join(code)`
- `expenses.list(query)`, `create`, `get`, `update`, `remove`, `restore`
- `payments.create`
- `imports.previewSplitwise(csv)`, `imports.splitwise(body)`
- `comments.list`, `create`, `remove`
- `receipts.upload(expenseId, Blob | {uri,name,type})`, `remove`, `url(receiptUrl)` (absolute URL; mobile adds the Bearer header itself)
- `groups.uploadCover(groupId, Blob | {uri,name,type})` → `GroupDetail`, `groups.removeCover(groupId)`; `expenses.list({q})` searches (`ExpenseFilter` includes `q`, so each search is its own cache entry)
- `balances.get`, `activity.list(query)`, `realtime.token`, `fx()`, `health()`
- Input types: `AuthStartInput`, `VerifyCodeInput`, `UpdateMeInput`, `DeleteAccountInput`, `AddFriendInput`, `CreateGroupInput`, `UpdateGroupInput`, `AddMemberInput`, `ExpenseInputBody`, `ExpenseListParams`, `PageParams`, `PaymentInputBody`, `CreateCommentInput`, `ImportSplitwiseBody`, `ReceiptFile`, `Api`.

### Keys (`keys.ts`)
`me`, `friends`, `friend(id)`, `groups`, `group(id)`, `expenses`, `expenseList(filter)`, `spending` (under `expenses`), `expense(id)`, `comments(id)` (under `expenses`), `balances`, `activity`, `fx`. Hierarchical: invalidating `["expenses"]` refreshes lists, details, comments and spending.

### Queries (`react/queries.ts`)
- `queries.*` option factories: me, friends, friend, groups, group, expense, comments, fx (staleTime 6 h, retry 1), invite (key `["invites", code]`, no retry), spending, balances, expenses (infinite, cursor), activity (infinite).
- Hooks: `useMe`, `useFriends`, `useFriend`, `useGroups`, `useGroup`, `useExpense`, `useComments`, `useBalances`, `useExpenses(filter)`, `useActivity`, `useFx`, `useSpending`, `useInvitePreview`.
- `useHydrated()`, `useHeld(opts)`.

### Mutations (`react/mutations.ts`)
- `mutations` map of `{fn, after}`; `mutationOptions(name, api, qc)`; type `Mutations`.
- Hooks: `useAuthStart`, `useVerifyCode` (clears cached reads; keeps queued writes only for the same user; seeds `me`), `useLogout`, `useUpdateMe`, `useDeleteAccount`, `useAddFriend`, `useRemoveFriend`, `useCreateGroup`, `useUpdateGroup`, `useUploadGroupCover`, `useRemoveGroupCover` (both invalidate groups + activity), `useDeleteGroup`, `useRestoreGroup`, `useAddMember`, `useRemoveMember`, `useGroupInvite`, `useJoinGroup`, `useRestoreExpense`, `usePreviewSplitwise`, `useImportSplitwise`, `useDeleteComment`, `useUploadReceipt`, `useDeleteReceipt`.
- Money-moving writes invalidate expenses, balances, groups, friends, activity.

### Offline (`react/offline.ts`)
- `CACHE_VERSION`, `queryDefaults`, `QUEUED`, `Queued`, `withId`, `queuedOptions`, `registerQueue`, `send`, `watchConflicts` (stale-edit 409s).
- Queued hooks: `useCreateExpense`, `useUpdateExpense`, `useDeleteExpense`, `useCreatePayment`, `useCreateComment` (each also has `fire`).
- `PendingWrite` (a payment carries its `id`, matched against `recordedPaymentIds` by Settle up, B-116), `pendingWrite(m)`, `usePendingWrites(only)`, `retryWrite(qc, key)` (re-send a failed write, same id), `dismissWrite(qc, key)`.
- `persistOptions(storage)`, `useOnline()`, `onRestored(qc)`.

### Pending (`react/pending.ts`)
- `PendingExpense` = `Expense & {pendingKey, failed?}`; `pendingExpense(m, meId, users)`; `useWithPending(saved, only)`.

### Sync (`react/sync.ts`)
- `startLiveSync(api, qc, myId, connect?)` → stop fn; `useLiveSync(myId)`.

## Rules and invariants
- No DOM-only or Node-only APIs in `client.ts` (runs in browser and React Native).
- The client never converts money; values stay strings.
- Queueable writes must go through `useQueued`/`send` so they get a client id and the `sync` scope.

## Tests
`client.test.ts` (headers, errors, 401 callback, Retry-After), `endpoints.test.ts` (paths and methods), `react/mutations.test.ts`, `react/offline.test.ts`, `react/pending.test.ts`, `react/queries.test.ts`, `react/sync.test.ts`. Run `bun test src` in the package.

## Gotchas
- `Retry-After` may be seconds or an HTTP date; junk → `undefined`.
- A non-JSON 2xx (captive-portal login page) is a `NetworkError`, so queued writes wait and retry.
- `joinGroup` invalidates `["invites"]`; `updateMe` refreshes every list that shows names.
- Live-sync pings invalidate everything except `fx`.
- Queued writes retry on `NetworkError` or 429 (waiting `Retry-After`), never on other errors.
- `queries.spending` fetches every page of `/me/spending` and returns one `{rows}`.

## Known issues
None.

## Offline rules added 2026-12-23 (hunt)

- `isFinalError(e)`: a 4xx other than 429. Such a failed write leaves `useWithPending` lists and is listed by `PendingWrites` with Dismiss (`dismissWrite`); retry only for the others.
- Queued writes carry `meta.owner` (the signed-in user id). `signedIn` uses it when `me` is missing, and `queuedOptions.mutationFn` refuses to send a write while someone else is signed in.
- `shouldDehydrateQuery` persists any query with data (also after a failed refetch); restore turns such entries back into `success`.
- Query hooks are wrapped in `held()`: with data on screen, an error is hidden except 403/404.
- Non-queued mutations (`useNamed`) use `networkMode: "always"`: offline they fail at once with `NetworkError`.
- `useWithQueuedEdit(query, expenseId)`: the expense with my latest queued (not finally refused) edit applied; edit forms open on it. Pending rows carry `splitInput`.
- `held()` also turns a paused first load (offline, nothing cached) into a `NetworkError`, so screens show "can't reach the server" instead of loading forever (hunt #32).
- `POST /groups` takes an optional client `id` (hunt #34); screens make it with `freshIdOnChange`.
