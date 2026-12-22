# api-invites-code: GET/POST /api/invites/[code] (preview, join by link) and its callers

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

Checked with no issue found: auth (401), CSRF origin check on POST, uuid param check, code entropy (122-bit uuid, unique), deleted/reset/unknown codes give 404, parameterised SQL, preview exposes only name/count, already-member join is idempotent (no duplicate activity), join vs reset/rename/delete row locking, removed members rejoining by an old link (documented decision), activity wording for link joins, web signed-out `?next=` flow.

### [medium] Mobile shows "This link doesn't work" for server errors and rate limiting
- Where: apps/mobile/src/features/join/JoinScreen.tsx:24-29
- Trigger: the preview GET fails with a 500, 503, 502 or 429 (any ApiError other than a NetworkError) and there is no cached data.
- Impact: a valid link is reported as reset or the group as deleted, with only "Go home" (no retry), so the user asks for a new link. The web page gets this right (JoinView.tsx: only NOT_FOUND means dead).
- Confidence: high
- Fix idea: show the dead-link state only for `isApiError(q.error, "NOT_FOUND")`; otherwise an error state with Retry.

### [low] Cached invite preview is never refetched when the link is opened again
- Where: packages/api-client/src/react/queries.ts:29-30 (inherits `staleTime: Infinity`, offline.ts:25; successful queries are persisted); mutations.ts:73-76 (`removeMember` does not invalidate `["invites"]`)
- Trigger: open a link (preview cached), then the link is reset or the group renamed/deleted by others (non-members get no live-sync ping); open the same link again in the same session. Or, with realtime off, join by link, leave the group, and reopen the link.
- Impact: stale name/member count; a dead link still shows "Join group" and fails with "Not found" (on mobile the stale card stays even after a refetch 404, because `!g` is false); in the leave case it says "You're already in" with "Open group" leading to a 404, so there is no way to rejoin until the app restarts.
- Confidence: medium
- Fix idea: `staleTime: 0` (or `refetchOnMount: "always"`) on the invite query.

### [low] Join link is lost if the mobile session turns out to be expired
- Where: apps/mobile/src/features/join/JoinScreen.tsx:17; apps/mobile/src/app/_layout.tsx:41-45
- Trigger: the app holds an expired/revoked token and the user opens a join link. JoinScreen mounts and immediately `takeJoin()`s the remembered code; the preview then returns 401 and signs the user out.
- Impact: after signing in again the user lands on home, not on the join screen; they must find and tap the link again.
- Confidence: medium
- Fix idea: clear the pending code only once the preview has succeeded (or returned 404).

### [low] Cold start from a join link while signed in can stack the join screen twice
- Where: apps/mobile/src/app/_layout.tsx:41-45; apps/mobile/src/app/+native-intent.tsx:6-9
- Trigger: app killed, user is signed in, taps a join link, and the auth token loads before the fonts (RootStack still returns null, so JoinScreen has not yet cleared the slot). `redirectSystemPath` remembers the code and the router also opens `/join/<code>` from the initial URL; the status effect then `router.push`es it again.
- Impact: after Join (which replaces only the top screen), Back returns to a second join screen.
- Confidence: low (depends on load order; not run on a device)
- Fix idea: only replay the pending code if the previous status was "signedOut".

### [low] Join racing the last member's account deletion soft-deletes the group under the new member
- Where: apps/web/src/server/features/Me/deleteAccount.ts:34-39; apps/web/src/server/features/Groups/invites.ts:38-43
- Trigger: sole member A deletes their account while B joins by link. B's join commits after the snapshot of deleteAccount's `UPDATE groups ... NOT EXISTS (group_members)` was taken; B holds only FOR SHARE on the group row, so Postgres does not re-evaluate the subquery after waiting.
- Impact: B gets 200 `{groupId}` and lands in a group that is already deleted (B can restore it).
- Confidence: medium (narrow window)
- Fix idea: in deleteAccount, lock those group rows `FOR UPDATE` before removing members and checking for emptiness.
