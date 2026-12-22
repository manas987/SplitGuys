# x-api-client-core: packages/api-client non-offline parts

Paths are under /Users/manaskushwaha/Desktop/projects/Splitwise. Traced in code; no tests run.

### [high] Signing back in after session expiry can silently delete the unsynced writes
- Where: packages/api-client/src/react/mutations.ts:22-24 (with react/offline.ts:245 and :252)
- Trigger: there are queued writes and the session expires. `signedIn` recognises "same person" only from the cached `me` query. That query is missing after a reload or app kill if either (a) its refetch got 401, leaving status "error", which `shouldDehydrateQuery` does not persist, or (b) the persisted cache is over a week old or has an old CACHE_VERSION, so `queries: []` while mutations are kept. Mobile example: onRestored refetches `me` -> 401 -> login screen -> app is killed while the user reads the code in email -> reopen, verify. Web always reloads the page to reach /login (apps/web/src/lib/api.ts:12).
- Impact: `prev` is undefined, so `qc.clear()` drops every queued expense, payment and comment of the same user, with no warning. Also noted in web-delete-account.md (same root cause, count once).
- Confidence: high for (b) and for mobile (a); medium for web (a), which depends on the throttled persister writing before the page unloads.
- Fix idea: persist the last signed-in user id outside the query cache and compare against that.

### [low] A connection lost or stalled while the response body is read is not handled as a network error
- Where: packages/api-client/src/client.ts:83-86 and :94
- Trigger: web; headers of a 2xx arrive, then the connection drops or stalls before the body finishes.
- Impact: `res.text()` is outside the try, so a raw TypeError is thrown instead of NetworkError and a queued write is marked failed rather than retried. The timeout is already cleared, so a stalled body can hang the serial write queue, which the comment at line 63 says cannot happen.
- Confidence: high for the code path; low frequency.
- Fix idea: read `res.text()` inside the same try and clear the timer after it.

### [low] Deleting a comment leaves its text in the cached activity feed
- Where: packages/api-client/src/react/mutations.ts:93 (server strips the text: apps/web/src/server/features/Comments/commentsService.ts:44-50)
- Trigger: open Activity, delete your own comment, return to Activity without a live-sync ping, focus or reconnect refetch (staleTime is Infinity).
- Impact: the deleted comment's text is still shown, including from the persisted cache.
- Confidence: high
- Fix idea: `invalidate(keys.expenses(), keys.activity())`, as createComment does.

### [low] Writes still in retry backoff are not cancelled by qc.clear() and can be sent as the next user
- Where: packages/api-client/src/react/mutations.ts:24, :45, :47; apps/mobile/src/state/AuthProvider.tsx:34
- Trigger: a queued delete or edit is retrying (429/5xx/NetworkError), the user confirms sign-out, and another account signs in on the device before the next retry. Removing a mutation from the cache does not stop its retryer, and the token is read at send time (client.ts:60).
- Impact: the old user's write is sent with the new user's session (succeeds only if the new user has access, e.g. a shared group), contrary to the comment at mutations.ts:21.
- Confidence: medium (React Query retryer behaviour not reproduced by a run)
- Fix idea: stamp queued writes with the user id and have mutationFn refuse on mismatch.

## Checked, nothing found
Bearer/cookie headers, query-string encoding, error mapping and Retry-After, path encoding in endpoints.ts, query keys, hydration hold, spending pagination, money kept as strings, invalidation for the other mutations, live-sync auth callback, stale-cookie handling on 401 (server clears it, so no /login redirect loop). Offline queue and pending rows were out of scope.
