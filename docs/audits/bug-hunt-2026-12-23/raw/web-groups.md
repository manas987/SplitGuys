# web-groups: /groups page, GroupsView, NewGroupDialog, and their API calls

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. All findings are traced in code, not run in a browser.

### [medium] Creating a group offline spins forever, then creates it silently later (possible duplicates)
- Where: apps/web/src/components/NewGroupDialog.tsx:33-39,80; packages/api-client/src/react/mutations.ts:68-71 (createGroup not queued; offline.ts:53 queryDefaults sets no mutation networkMode)
- Trigger: go offline, open New group, submit. React Query's default networkMode "online" pauses the mutation: the button spins and no error appears. Close the dialog, reopen, submit again, then reconnect.
- Impact: no feedback; the paused mutations fire on reconnect even though the dialog was dismissed, creating one group per attempt (the server has no idempotency id). A reload instead drops them silently (only QUEUED writes persist). The offline banner only mentions expenses.
- Confidence: high
- Fix idea: disable submit with an "You're offline" message (useOnline), or set `networkMode: "always"` on createGroup so it fails at once.

### [medium] A failed background refetch replaces the cached group list with "Something went wrong"
- Where: apps/web/src/views/GroupsView.tsx:41-42 (`q.error` checked before using `q.data`)
- Trigger: groups are cached; a refetch on tab focus or a live ping fails (server 500, or unreachable while the browser still reports online).
- Impact: usable cached data is hidden behind an error card, contrary to the offline-first design. Also, only `status: "success"` queries are persisted (packages/api-client/src/react/offline.ts, shouldDehydrateQuery), so a reload while the server is still down has no groups at all.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [medium] Sidebar "New group" does nothing when already on /groups
- Where: apps/web/src/views/GroupsView.tsx:22; apps/web/src/lib/useQueryParam.ts:72-78; apps/web/src/components/Sidebar.tsx:65
- Trigger: user with no groups, on /groups (desktop, expanded sidebar), clicks "+ New group" (href /groups?new=1). GroupsView stays mounted and useOnceParam only reads the param in its first-render useState.
- Impact: the dialog does not open and ?new=1 stays in the URL (so a refresh opens it unexpectedly).
- Confidence: high
- Fix idea: have useOnceParam react to the current search param in an effect (open, then drop it).

### [low] A lost response on create group leads to a duplicate on retry
- Where: apps/web/src/components/NewGroupDialog.tsx:37; packages/validator/src/groups.ts:6-11 (no client id); apps/web/src/server/features/Groups/groupsService.ts:36-57
- Trigger: POST /api/groups commits but the response is lost or takes over 30 s (NetworkError). The dialog says "Couldn't create the group." and the user presses Create again. Closing the dialog while pending and submitting again does the same.
- Impact: two identical groups.
- Confidence: high
- Fix idea: send a client-generated group id (as expenses do) and make the insert idempotent.

### [low] Friend check in createGroup runs outside the transaction and takes no user lock
- Where: apps/web/src/server/features/Groups/groupsService.ts:33-35
- Trigger: a selected friend's account deletion (or unfriending) commits between friendsAmong and the member insert.
- Impact: a "Deleted user" (or a no-longer friend) becomes a member of the new group; deleteAccount has already run and will never remove them.
- Confidence: medium (narrow window)
- Fix idea: inside the tx, lockUsers on the members and then run the friend check.

### [low] Balance pill with several currencies overflows the group card
- Where: apps/web/src/components/BalanceBadge.tsx:19,29-33; apps/web/src/views/GroupsView.tsx:62-65
- Trigger: a group where you owe in 3 or more currencies, on a 360-390 px phone. All amounts share one `whitespace-nowrap` pill with fixed height h-6.
- Impact: the pill runs under the avatar stack or past the card edge; `min-w-0` on the wrapper cannot shrink it.
- Confidence: medium (from CSS, not rendered)
- Fix idea: render one pill per currency in this context, or allow the pill to wrap (h-auto).

### [low] Offline with no cached data shows skeletons forever
- Where: apps/web/src/views/GroupsView.tsx:39-40
- Trigger: offline with no cached groups (cache older than a week, or dropped as above). With networkMode "offlineFirst" the first fetch fails and the retry pauses, so the query stays `isPending`.
- Impact: endless loading cards, no explanation or retry beyond the generic offline banner (which says "Showing saved data").
- Confidence: medium
- Fix idea: when `q.isPending && q.fetchStatus === "paused"`, show an "offline, nothing saved yet" state.

### [low] More than 50 selected friends fails with a bare "Invalid request"
- Where: apps/web/src/components/NewGroupDialog.tsx:65-72; packages/validator/src/groups.ts:10
- Trigger: select 51 friend chips and submit. The same message appears for a name with an inner tab or bidi control character (common.ts Name refine).
- Impact: the user cannot tell what is wrong (`details` are ignored by the dialog).
- Confidence: high
- Fix idea: cap the selection at 50 in the UI and show the field error from `err.details`.

### [low] Group cover thumbnail has no fallback when the image cannot load
- Where: apps/web/src/components/Avatar.tsx:65
- Trigger: offline (the service worker never caches /api/) or a 404 after the cover was replaced, with a stale cached group list.
- Impact: blank or broken square instead of the type tile.
- Confidence: medium
- Fix idea: `onError` falls back to the emoji tile.
