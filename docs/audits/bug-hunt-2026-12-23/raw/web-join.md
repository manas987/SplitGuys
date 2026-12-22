# web-join: /join/[code] page, sign-in and return-to-join flow, client API calls

All file:line references re-verified against the working tree on 2026-12-23 (tree has uncommitted changes). No tests were run.

### [medium] Join group and sign-in spin forever when offline, then fire later
- Where: packages/api-client/src/react/mutations.ts (115-117 `useNamed`, 136 `useJoinGroup`); packages/api-client/src/react/offline.ts:23-32 (`queryDefaults` sets `networkMode` for queries only); apps/web/src/views/JoinView.tsx:34-38
- Trigger: join card (or login form) loaded, connection drops, click "Join group" (or "Continue" / "Sign in").
- Impact: React Query's default networkMode "online" pauses the mutation: endless spinner, the "Couldn't join. Check your connection" / "Couldn't reach the server" messages never appear, and the request is sent whenever the connection returns (not persisted, so lost on reload). The login page has no offline banner.
- Confidence: high
- Fix idea: `networkMode: "always"` for non-queued mutations, so offline fails at once with NetworkError.

### [low] A failed background refetch replaces a loaded join card with an error screen
- Where: apps/web/src/views/JoinView.tsx:21
- Trigger: card showing (or restored from the persisted cache); tab refocus or reconnect refetch (`refetchOnWindowFocus: "always"`, `retry: false` for invites) gets a 5xx or network error.
- Impact: `q.error` is checked even though `q.data` exists: the group name and Join button vanish behind "Something went wrong."
- Confidence: high
- Fix idea: show ErrorState only when `!q.data`.

### [low] Link reset or group deleted before the click: bare "Not found" under a live Join button
- Where: apps/web/src/views/JoinView.tsx:38
- Trigger: preview loaded, a member resets the link (or deletes the group), user clicks "Join group".
- Impact: shows the raw server message "Not found" (a 500 shows "Internal server error"); the button stays and keeps failing instead of the "This link doesn't work" state.
- Confidence: high
- Fix idea: on join NOT_FOUND render the dead-link EmptyState (or refetch the preview); friendly text for 5xx.

### [low] Signed-in visit to /login?next=/join/<code> drops the invite
- Where: apps/web/src/proxy.ts:17
- Trigger: invite opened signed out (lands on /login?next=/join/x), user signs in in another tab, then reloads the first tab.
- Impact: redirected to /dashboard; `next` is ignored and the invite is lost.
- Confidence: high
- Fix idea: redirect to `safeNext(searchParams.get("next"))`.

### [low] Joining while the same account is being deleted leaves a "Deleted user" member
- Where: apps/web/src/server/features/Groups/invites.ts:36-45 (joinByInvite); apps/web/src/server/features/Me/deleteAccount.ts:17,29-40
- Trigger: two devices: join is in flight while account deletion commits. joinByInvite takes no user lock and never rechecks status; its insert waits on the users FK behind deleteAccount's FOR UPDATE, then succeeds after deletion, whose membership list was already read.
- Impact: a deleted user stays a member of a live group (count includes them) until someone removes them. Related: if they were the sole member, the empty-group soft delete may also run against a stale snapshot and delete the group the joiner just joined (or the reverse).
- Confidence: medium (not reproduced)
- Fix idea: in joinByInvite, `SELECT 1 FROM users WHERE id=$1 AND status='active' FOR SHARE` before inserting.

### [low] Opening an uncached invite link offline serves the dashboard shell
- Where: apps/web/public/sw.js:29 (navigate fallback to `caches.match("/dashboard")`)
- Trigger: PWA installed/service worker active, offline, open /join/<code> never visited before, /dashboard cached.
- Impact: dashboard content is served for the join URL; nothing says the invite could not be loaded.
- Confidence: low (client router behaviour with the mismatched document not verified)
- Fix idea: serve a small offline page for routes with no cached copy, at least for /join.

### [low] Long unbroken group name overflows the join card
- Where: apps/web/src/views/JoinView.tsx:28
- Trigger: group name that is one long unbroken word (names allow up to 100 characters, packages/validator/src/common.ts:44) on a phone.
- Impact: the 32px heading has no `break-words`, so it spills past the card and can scroll the page sideways.
- Confidence: high (no break-word/overflow-wrap rule in any web CSS)
- Fix idea: add `break-words` to the h1.
