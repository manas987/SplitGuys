# api-group-invite: POST / PATCH /api/groups/[id]/invite (get join link, reset it)

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [medium] Offline share/reset of the invite link hangs silently, then runs by itself on reconnect
- Where: packages/api-client/src/react/mutations.ts:71 (`groupInvite` keeps React Query's default mutation `networkMode: "online"`; offline.ts:29 sets `offlineFirst` for queries only); apps/mobile/src/features/groups/shareInvite.ts:9-16; apps/web/src/components/InviteLink.tsx:21-37
- Trigger: go offline, tap "Share link", "Invite" or "Show invite link", or confirm "Reset link". The mutation is paused, not failed.
- Impact: the `onError` message ("Couldn't get the invite link. Are you online?") never shows. Buttons with `loading` spin indefinitely (the mobile header share icon and reset button show nothing at all). On reconnect the request is sent without a new action: the share sheet can open unprompted, and a confirmed reset kills the old links at that later time (with no toast if the screen was left). The paused write is not persisted, so it is lost if the app is killed.
- Confidence: high
- Fix idea: give `groupInvite` `networkMode: "always"` so it fails at once with a NetworkError.

### [low] Settings card keeps sharing a dead link after someone else resets it
- Where: apps/web/src/components/InviteLink.tsx:34-49
- Trigger: member A clicks "Show invite link" (URL kept in local `useState`); member B resets the link; A, still on the page, clicks "Share link".
- Impact: A copies or sends the old URL, which now 404s ("This link doesn't work"). The reset logs no activity and pings nobody, so nothing refreshes A's card.
- Confidence: high
- Fix idea: have "Share link" fetch the link again (POST) before sharing, as the header button and mobile already do.

### [low] Link get/reset checks membership outside a transaction
- Where: apps/web/src/server/features/Groups/invites.ts:14-21
- Trigger: A's PATCH passes `requireMember`, then B's removal of A commits before A's `UPDATE groups SET invite_code = ...` runs.
- Impact: a just-removed member still resets the link (killing the one others shared) or receives the current or new code and can rejoin with it. The window is very narrow. It contradicts docs/server/features/Groups.md ("Every write runs requireMember(..., lock=true) inside its tx"). A concurrent group delete only writes a code onto a deleted group, which is harmless.
- Confidence: high (race traced in code; hard to hit)
- Fix idea: wrap in `withTx` and call `requireMember(c, groupId, me, true)`.

### [low] Web "Invite" may fail to share or copy on Safari because the gesture is used up by the request
- Where: apps/web/src/components/InviteLink.tsx:10-18, 25
- Trigger: Safari/iOS, header "Invite" button on a slow network: `navigator.share` / `clipboard.writeText` are called only after the POST resolves.
- Impact: both can reject with NotAllowedError, leaving only the 15 s "Invite link: <url>" toast.
- Confidence: low (depends on WebKit user-activation timing; not tested on a device)
- Fix idea: fetch the link before the click (or on first click reveal it with a second "Share" button).

## Checked, no finding
route.ts wrapper (auth, CSRF origin check, per-user write limit, uuid param check), handlers, `inviteLink` authorization (non-member 404, deleted group 404), code generation and uniqueness (migration 0008), reset vs concurrent join (`FOR SHARE` rechecks the code), URL construction from normalised APP_ORIGIN, api-client method mapping, hiding of share controls on deleted groups (web and mobile), account deletion leaving empty groups (soft-deleted). "Invite link kept when a member is removed" is a documented decision and is not reported.
