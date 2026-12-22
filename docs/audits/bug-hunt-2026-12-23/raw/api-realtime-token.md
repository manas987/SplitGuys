# api-realtime-token: GET /api/realtime/token and the server code behind it

No authorization problem: the token is subscribe-only on `user:<own id>`, 1 h, clientId = own id, id taken from the session only; pings carry no data; the publish JWT (`user:*`, 60 s) is never returned to clients.

### [low] Any transient 4xx/503 on the token request switches live sync off until the app restarts
- Where: packages/api-client/src/react/sync.ts:26
- Trigger: on connect or the hourly token renewal, the token request gets a 503 that is not `REALTIME_OFF` (platform/proxy outage page, parsed as ApiError status 503), or a 403/404/408 from a firewall or mid-deploy. All are mapped to statusCode 403.
- Impact: Ably goes to `failed` and never retries; the client is only recreated when `myId` changes (web reload, app restart or re-login). Other people's changes stop appearing live (mobile still refetches on app foreground, web on tab focus).
- Confidence: high (mapping traced in code; `failed` on 403 is Ably's documented behaviour, which the code comment relies on)
- Fix idea: return 403 only for `isApiError(e, "REALTIME_OFF")` or status 401; everything else 500.

### [low] A late first connection does not catch up on missed pings
- Where: packages/api-client/src/react/sync.ts:33-34
- Trigger: the app loads its data, but Ably cannot connect (token request 500/429, WebSocket blocked or slow) and first succeeds minutes later; someone adds an expense in between.
- Impact: the first `connected` is always skipped on the assumption that data was just fetched, so the change stays invisible until another ping, reconnect or focus refetch.
- Confidence: high
- Fix idea: skip only if the first `connected` arrives within a few seconds of `startLiveSync`.

### [low] Deleting an account does not ping friends who share no group with it
- Where: apps/web/src/server/features/Me/deleteAccount.ts:41
- Trigger: A and B are friends with no common group; B (settled) deletes the account while A has the app open.
- Impact: friendships are removed with no `logActivity`/`notify` (only group members are pinged, via `removeMemberIn`), so A keeps seeing B in the friend list and can start an expense with them that the server should then reject. Stale until a focus refetch. Not among the ping-less writes documented in shared/activity.ts:9 (comment delete, receipts, profile edits).
- Confidence: high
- Fix idea: collect friend ids before the DELETE and `afterCommit(c, () => notify(ids))`.

### [low] Ping for a group of more than 100 members is one oversized batch publish
- Where: apps/web/src/server/realtime/ably.ts:44,51
- Trigger: a group grown past 100 members through the invite link or repeated member adds (no member cap on those paths; only create/import cap at 50), then any write in it.
- Impact: all channels go in a single `/messages` batch spec; if Ably's per-request channel limit (100, from memory of Ably docs, not verified here) applies, the whole request is rejected, only logged, and nobody is pinged.
- Confidence: low
- Fix idea: chunk `channels` into groups of 100.

## Checked, no finding
Route/`route()` auth wrapper and 401/503 paths; JWT construction (HS256, kid, exp, capability); malformed/missing key; `notify` error handling and `afterCommit` ordering; recipients of member add/remove/join/leave and group delete/restore (removed member is included); client close on sign-out; CSP hosts.
Not reported as bugs: a token stays usable up to 1 h after logout/account deletion (only data-less pings); the endpoint has no rate limit, but limiting it would not stop one token opening many Ably connections (shared connection quota).
