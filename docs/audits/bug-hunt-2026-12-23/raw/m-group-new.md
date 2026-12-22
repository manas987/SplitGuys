# m-group-new: Mobile route apps/mobile/src/app/groups/new.tsx

Abbreviations: NGS = apps/mobile/src/features/groups/NewGroupScreen.tsx; offline.ts / mutations.ts are in packages/api-client/src/react/.

### [medium] Create group while offline spins with no message and can create duplicates later
- Where: NGS:29, NGS:33; offline.ts:24-32 (`queryDefaults` sets `networkMode` for queries only); offline.ts:34 (`QUEUED` has no createGroup); apps/mobile/src/state/queryClient.ts:15,25
- Trigger: Go offline, enter a name, tap Create group. The mutation uses React Query's default `networkMode: "online"`, so it pauses and the button spins. Tap Back, open New group again, create again, then reconnect.
- Impact: Both paused mutations run, giving two identical groups, with no toast for the abandoned one. If the app is killed first, the group is silently lost (only queued writes are persisted).
- Confidence: high (traced; not run on a device)
- Fix idea: Disable Create with an offline note (`useOnline()`), or give createGroup `networkMode: "always"` so it fails with the network error.

### [medium] Retrying after a lost response creates a second group
- Where: NGS:29; packages/validator/src/groups.ts:6-11 (no id field); apps/web/src/server/features/Groups/groupsService.ts:28-52; packages/api-client/src/client.ts:63-82 (30 s timeout becomes NetworkError)
- Trigger: The server commits the group but the response is lost or slower than 30 s (or `groupDetail` at groupsService.ts:52 fails after the commit). The screen shows an error and the user taps Create group again.
- Impact: Duplicate group with the same members and two activity entries.
- Confidence: high
- Fix idea: Send a client-generated group id and make the insert idempotent, as for expenses.

### [low] Members section is blank while friends are loading, offline with no cache, or failed
- Where: NGS:47-54
- Trigger: Open New group when `useFriends` has no data (pending, paused or errored).
- Impact: Only the "You" chip shows, with no spinner, error or retry. The user may think they have no friends and create a solo group.
- Confidence: high
- Fix idea: Render loading and error-with-retry states from `friends.isPending` / `friends.error`.

### [low] Create error is rendered below the fold
- Where: NGS:56 (last item in the ScrollView) vs NGS:33 (button in the pinned footer)
- Trigger: Keyboard up (name autofocuses) or many friends, then Create fails (422, 429, network).
- Impact: The spinner stops and nothing visible changes.
- Confidence: high
- Fix idea: Render the error in the footer above the button.

### [low] Group name has no maxLength; a long name fails with a bare "Invalid request"
- Where: NGS:35; packages/validator/src/common.ts:44 (`max(100)`); apps/web/src/server/http/route.ts:105
- Trigger: Paste a name over 100 characters and tap Create.
- Impact: 400 with the message "Invalid request", which does not say the name is too long.
- Confidence: high
- Fix idea: `maxLength={100}` on the Input (`Input` passes it through).

### [low] Selecting more than 50 friends is allowed, then rejected with "Invalid request"
- Where: NGS:27; packages/validator/src/groups.ts:10
- Trigger: A user with 51 or more friends selects 51 and taps Create.
- Impact: Generic 400 with no hint about the limit.
- Confidence: high
- Fix idea: Stop `toggle` at 50 and say why.

### [low] A selected friend who leaves the friends list cannot be deselected
- Where: NGS:26-29, NGS:47-53 (`memberIds` is never reconciled with `friends.data`); groupsService.ts:31-32; Me/deleteAccount.ts:41
- Trigger: Select a friend, then they delete their account (or the friendship is removed from another device) and the list refetches. Tap Create.
- Impact: The chip is gone but the id is still sent; 422 "Group members must be your friends" until the screen is reopened.
- Confidence: high
- Fix idea: Send `memberIds.filter((id) => friends.data?.some((f) => f.user.id === id))`.

### [low] A connection drop right after creation leaves the button spinning on a group that already exists
- Where: mutations.ts:54 and mutations.ts:109-111 (`onSuccess` awaits the invalidations before NGS's `onSuccess` runs); offline.ts:29-30
- Trigger: POST /groups succeeds, then the connection drops while the groups/balances/activity refetches are in flight. Their retry pauses until reconnect.
- Impact: No toast or navigation and the spinner stays. Leaving and creating again duplicates the group.
- Confidence: medium (follows React Query's paused-retry behaviour; not run)
- Fix idea: Do not return the invalidation promise for createGroup (`void` it).

### [low] Server: create group can race a friend's account deletion
- Where: groupsService.ts:31-32 (friend check outside the transaction), 33-51 (no `lockUsers`); Me/deleteAccount.ts:18, 29-34
- Trigger: A friend's account deletion commits between the friend check and the member insert, or reads its group list before the insert commits.
- Impact: A "Deleted user" is left as a member of the new group.
- Confidence: medium (narrow window, traced only)
- Fix idea: Move `friendsAmong` inside the transaction after `lockUsers(c, [me, ...others])`.

### [low] Currency search text survives dismissing the sheet
- Where: apps/mobile/src/features/expenses/PickerSheets.tsx:21, 27, 33 (`q` cleared only when a row is picked)
- Trigger: Open Default currency, type "yen", close with the backdrop or Back, reopen.
- Impact: The list opens still filtered, and the current currency may be hidden.
- Confidence: high
- Fix idea: Clear `q` in an `onClose` wrapper.

### [low] "Create group" from the expense form does not return to the expense with that group
- Where: apps/mobile/src/features/expenses/WhoField.tsx:78; NGS:29 (`router.replace`)
- Trigger: In Add expense with no matching friends or groups, tap Create group and create one.
- Impact: The user lands on the group screen; going back shows the form without the new group selected.
- Confidence: medium
- Fix idea: Pass a return parameter and go back with the new groupId preselected.

## Checked, nothing found
Currency defaulting (client omits it, server applies the user's default), whitespace-only name, type values match the schema, member de-duplication and self-removal, friends-only authorization, rate limit (60/h), dark-mode colours on chips, card, button and sheet.
