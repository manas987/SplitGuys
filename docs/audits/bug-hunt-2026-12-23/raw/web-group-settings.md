# web-group-settings: /groups/[id]/settings page, its components and the client side of its API calls

Paths are relative to the repo root.

### [medium] Sole member can leave, orphaning a live group that its invite link still opens
- Where: apps/web/src/server/features/Groups/membersService.ts:56-72 (`removeMemberIn`); UI apps/web/src/views/GroupSettingsView.tsx:178-182
- Trigger: a group with one member (or only that member is left), balances zero; click "Leave group". The server deletes the last membership and does not soft-delete the group. `deleteAccount.ts:44-48` handles exactly this case, the leave path does not.
- Impact: nobody can see, delete or restore the group. Anyone holding an old invite link can still join (`invites.ts:36-42` only checks `deleted_at IS NULL`) and reads the whole expense history and former members' names. The confirm text "Someone in the group can add you back" is false.
- Confidence: high
- Fix idea: in `removeMemberIn`, soft-delete the group when no members remain (reuse the query in deleteAccount).

### [medium] Offline, every settings action silently pauses and replays later, or is lost on reload
- Where: packages/api-client/src/react/offline.ts:19-28 (`queryDefaults` sets no mutation `networkMode`, so the default "online" pauses them), offline.ts:249-253 (only queued writes are persisted); apps/web/src/views/GroupSettingsView.tsx:165-182
- Trigger: go offline, open settings from cache, confirm "Leave group" or "Remove". Nothing happens and there is no spinner or toast. Delete, Save, invite link and cover upload spin forever.
- Impact: the destructive action runs silently whenever the connection returns, possibly after the user thinks it failed (and clicked several times); a reload drops it without notice. The offline banner only mentions expenses.
- Confidence: high
- Fix idea: disable these controls when `!useOnline()`, or use `networkMode: "always"` for non-queued mutations so they fail with a message.

### [medium] Action error banner is never cleared
- Where: apps/web/src/views/GroupSettingsView.tsx:85, 93 (`setError` is only ever called from `fail`; never with null), rendered at 110 and 173
- Trigger: try "Leave group" with a balance (409), settle up or do any other action that succeeds (toggle, remove, delete).
- Impact: the old "Settle up first..." message stays beside later successful actions, including on the deleted-group card with its Restore button. It is also rendered far below the toggle or member row that failed. Similarly the Details `update.error` (line 62) survives "Discard" (no `update.reset()`).
- Confidence: high
- Fix idea: `setError(null)` when starting each action; call `update.reset()` on Discard.

### [low] "Their balance" message is wrong for Leave, Delete and in-flight-expense conflicts
- Where: apps/web/src/views/GroupSettingsView.tsx:31-32
- Trigger: click "Leave group" while you owe money, or "Delete group" while anyone is unsettled; or remove a member while an expense with them is saving (server says "try again", membersService.ts:64).
- Impact: all show "Settle up first: their balance in this group isn't zero.", which replaces the server's correct message ("Settle up before leaving the group", "Everyone must be settled up before deleting this group", "...try again").
- Confidence: high
- Fix idea: for BALANCE_NOT_ZERO show `e.message`.

### [low] After leaving, "404 Page not found" flashes before the redirect, and Back returns to it
- Where: apps/web/src/views/GroupSettingsView.tsx:87 and 180; packages/api-client/src/react/mutations.ts:37, 73-76, 108-116
- Trigger: leave a group. The mutation's `onSuccess` awaits invalidation of `["groups", id]`, which refetches to 404 while the per-call `onSuccess` (toast + `router.push`) is still waiting for every other refetch.
- Impact: the full NotFound screen flashes on a successful leave (longer on slow links). Because it uses `push`, browser Back lands on the dead settings page.
- Confidence: high (flash length depends on network)
- Fix idea: navigate with `router.replace` and remove the group query instead of refetching it on self-removal.

### [low] A failed background refetch replaces the loaded page and discards edits
- Where: apps/web/src/views/GroupSettingsView.tsx:88
- Trigger: page loaded, user is typing a new name; a focus, reconnect or live-sync refetch returns 500 or a network error. `q.error` is set while `q.data` still exists.
- Impact: the whole page becomes "Something went wrong", the form unmounts and the typed changes are lost. It also hides usable cached data in an offline-first app.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [low] Unsaved Details edits are wiped by someone else's change; a stale page overwrites theirs
- Where: apps/web/src/views/GroupSettingsView.tsx:133 (`key` includes name, type, currency) and 68
- Trigger: (a) you are typing a new name and another member changes the currency; live sync refetches and the form remounts. (b) with a stale cache (realtime off or missed ping), you change only the type and Save: name and currency are sent too.
- Impact: (a) your typing silently disappears; (b) their rename or currency change is silently reverted.
- Confidence: high
- Fix idea: key on `g.id` only, keep per-field overrides, and PATCH only the fields that changed.

### [low] Invite card keeps sharing a link that another member already reset
- Where: apps/web/src/components/InviteLink.tsx:34, 46-51; apps/web/src/server/features/Groups/invites.ts:14-22 (reset logs no activity, so no ping)
- Trigger: tap "Show invite link"; another member (or your other device) taps "Reset link"; you then tap "Share link".
- Impact: the dead URL held in local state is shared or copied with a success toast; recipients get "link doesn't work". The displayed URL stays stale until the page is left.
- Confidence: high
- Fix idea: fetch the link again (POST) inside the Share click, as `ShareInviteButton` does.

### [low] Old cover error stays after later successful actions
- Where: apps/web/src/components/GroupCoverPanel.tsx:13-21, 29, 47
- Trigger: "Replace" with a GIF or a file over 4 MB (sets `problem`), then "Remove" the cover and add a valid one through the drop zone, which calls `send` directly and never clears `problem`.
- Impact: "Use a JPEG, PNG or WebP image." stays under the newly uploaded cover.
- Confidence: high
- Fix idea: clear `problem` in `send` and in the remove confirm.

### [low] Failed "Undo" after deleting a group is silent
- Where: apps/web/src/views/GroupSettingsView.tsx:186
- Trigger: delete the group, press Undo in the toast while the restore fails (network down, 429, 500).
- Impact: the toast has already gone, no error appears, and the group stays deleted while the user believes they undid it.
- Confidence: high
- Fix idea: pass `{ onError: fail }` (and a success toast) to `restore.mutate`.

### [low] Add member gives a generic "Invalid request" for over-long names
- Where: apps/web/src/components/AddMemberForm.tsx:47 (no `maxLength`; server `Name` max 100, packages/validator/src/common.ts)
- Trigger: paste a name longer than 100 characters and press Add.
- Impact: the form shows only "Invalid request" with no hint which field is wrong.
- Confidence: high
- Fix idea: add `maxLength={100}` to the name input.
