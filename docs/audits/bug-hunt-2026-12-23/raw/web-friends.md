# web-friends: web /friends page (FriendsView, AddFriendDialog, their hooks and API calls)

All paths are under /Users/manaskushwaha/Desktop/projects/Splitwise.

### [medium] Every 400 in Add friend is shown as "They're new here. Add their name too."
- Where: apps/web/src/components/AddFriendDialog.tsx:27
- Trigger: (a) enter your own email (server: 400 "You cannot add yourself as a friend", friendsService.ts `addFriend`); (b) enter `a@b`, which passes the browser's `type=email` check but fails `z.email()`; (c) a name over 100 characters (the input has no maxLength) or with control/bidi characters. All return VALIDATION_ERROR.
- Impact: wrong message. The user adds a name, submits again and gets the same message with no way to learn the real problem.
- Confidence: high
- Fix idea: show "Add their name" only when the name is empty and `err.message` is "Name is required to invite a new user"; otherwise show `err.message` (and field details for zod errors), and set `maxLength={100}` on the name input.

### [medium] "Add" button on a non-friend row fails silently
- Where: apps/web/src/views/FriendsView.tsx:37
- Trigger: `add.mutate` has no `onError` and there is no global mutation error handler (providers.tsx only watches STALE_EDIT). Examples: 429 (60/h), 500, network failure, 404 (they left the only shared group), or 409 ALREADY_FRIENDS (they added you meanwhile and the ping was missed).
- Impact: the spinner stops and nothing happens. On 409/404 the list is not invalidated (`friendsChanged` runs only on success), so the stale row stays and every click fails the same way until a refetch.
- Confidence: high
- Fix idea: add `onError` that toasts the message and refetches friends and balances.

### [medium] A failed background refetch replaces the cached friends list with "Something went wrong"
- Where: apps/web/src/views/FriendsView.tsx:62
- Trigger: the list is cached, the browser reports online, and `GET /api/friends` fails (server unreachable, weak Wi-Fi or 500) on focus, app start or a live-sync ping. React Query keeps `data` and sets `error`; the view checks `q.error` before showing data.
- Impact: the saved list is hidden. This contradicts the offline-first reads in docs/architecture/offline-and-sync.md (mobile was changed to show cached data over errors, A-10). The errored query is also left out of the next persisted cache (only `success` queries are dehydrated, offline.ts `shouldDehydrateQuery`).
- Confidence: high
- Fix idea: `q.error && !q.data ? <ErrorState/> : ...`.

### [medium] Sidebar "Add friend" does nothing when already on /friends
- Where: apps/web/src/views/FriendsView.tsx:45 (with apps/web/src/lib/useQueryParam.ts `useOnceParam`, apps/web/src/components/Sidebar.tsx:74)
- Trigger: no friends and no balances, on /friends at desktop width, click the sidebar's "Add friend" (`/friends?invite=1`). Same route, so FriendsView does not remount and `useOnceParam`'s `useState` keeps its first value (false).
- Impact: the dialog does not open, `?invite=1` stays in the URL, and further clicks do nothing.
- Confidence: high
- Fix idea: in `useOnceParam`'s consumer, react to later param changes (e.g. derive open from `params.get("invite")` and clear it on close).

### [low] Balances loading or failing shows "No friends yet" or silently drops non-friends
- Where: apps/web/src/views/FriendsView.tsx:44 and :62
- Trigger: a user with no friendships but with balances against group members (e.g. joined by invite link). `GET /friends` resolves `[]` while `GET /balances` is still pending or has failed.
- Impact: the "No friends yet / Add a friend" empty state flashes, or stays for good if balances failed; no error or retry. With some friends, the non-friend rows are simply missing.
- Confidence: high
- Fix idea: treat the page as pending while balances is pending with no data, and show an error with retry if it failed with no data.

### [low] Offline, Add friend spins forever with no explanation, then sends later
- Where: apps/web/src/components/AddFriendDialog.tsx:37, apps/web/src/views/FriendsView.tsx:37 (packages/api-client/src/react/mutations.ts `useNamed`)
- Trigger: go offline and press "Add friend" or a row's "Add". The mutation is not queueable and uses React Query's default `networkMode: "online"`, so it pauses with `isPending` true.
- Impact: endless spinner and no message. Closing the dialog does not cancel it: it is sent on reconnect with no toast (the per-call callbacks are gone), or lost on reload (not persisted).
- Confidence: high
- Fix idea: disable the buttons with an "offline" hint via `useOnline()`.

### [low] Balance pill squeezes or clips the name on phone widths
- Where: apps/web/src/views/FriendsView.tsx:25-37, apps/web/src/components/BalanceBadge.tsx (`whitespace-nowrap` pill)
- Trigger: about 375px wide with a non-friend row (avatar + large balance pill + Add button; the name is `flex-1` with basis 0, so `flex-wrap` does not wrap until the name is about zero wide), or any row with 3 or more currencies in one direction (the single pill cannot wrap).
- Impact: the name truncates to a few characters or nothing, or the pill is cut off by the list's `overflow-hidden`.
- Confidence: medium (from the layout classes, not rendered)
- Fix idea: give the name column a min width (`min-w-24`) and let the pill's amounts wrap.
