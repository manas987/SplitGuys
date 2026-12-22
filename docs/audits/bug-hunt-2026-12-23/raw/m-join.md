# m-join: mobile route apps/mobile/src/app/join/[code].tsx

Second pass, after repo access was restored: the previously unread UI kit, AuthForm/login, sync.ts, invite server code
and expo-router navigation code are now read. No dark-mode bug found. Nothing was run on a device.
Findings 1, 4, 5, 6, 7 and the offline join overlap api-invites-code.md / web-join.md; deduplicate.

### [high] Play-installed builds will not verify the invite App Link
- Where: apps/web/public/.well-known/assetlinks.json:8; apps/mobile/app.config.ts:96-103; docs/ops/release-android.md:24-35; docs/ops/play-store.md:20
- Trigger: install from Google Play (Play App Signing kept on). The only fingerprint in assetlinks.json is the upload certificate (identical to release-android.md:25), but Play re-signs with its own app signing key.
- Impact: https://.../join/<code> opens the browser, not the app, for every Play user. release-android.md:35 says to use the Play key for signature checks, but play-store.md has no step to add it here.
- Confidence: high
- Fix idea: after the first upload, add the App integrity "app signing key" SHA-256 to the array, redeploy, and add that step to play-store.md.

### [medium] Any server error says "This link doesn't work"
- Where: apps/mobile/src/features/join/JoinScreen.tsx:22-27
- Trigger: preview fails with 429, 500/502/503 or anything other than NetworkError (packages/api-client/src/react/queries.ts:30 has `retry: false`).
- Impact: a valid link is reported as reset or the group deleted, with only "Go home" and no retry.
- Confidence: high
- Fix idea: show the dead-link state only for NOT_FOUND; otherwise errorMessage with "Try again".

### [medium] A failed "Send a new code" shows no error
- Where: apps/mobile/src/features/auth/AuthForm.tsx:28-31, 44, 98
- Trigger: signed-out invitee on the code step taps "Send a new code" and it fails (429, offline timeout, 500). `m` is `verify`, which `send` just reset, so `error={m.error ? msg : undefined}` is undefined while `start.error` holds the failure.
- Impact: nothing visible happens. On RATE_LIMITED the "Sign in" button is also disabled with no reason shown, even though the earlier code may still be valid. Contradicts the comment at line 30.
- Confidence: high
- Fix idea: `error={err ? (msg ?? undefined) : undefined}` on the code input.

### [medium] Join tapped offline spins, then joins later without navigating
- Where: JoinScreen.tsx:40-41; packages/api-client/src/react/mutations.ts:136; offline.ts:23-31 (networkMode is set for queries only)
- Trigger: preview loaded, connection drops, tap "Join group". The auth buttons (AuthForm.tsx:63) behave the same way.
- Impact: the mutation is paused (default networkMode "online"): endless spinner, no error. It fires on reconnect; if the user has left the screen, the join happens with no toast or navigation.
- Confidence: high for the pause; medium for the dropped callbacks
- Fix idea: `networkMode: "always"` for joinGroup (and auth) so it fails with a NetworkError.

### [low] Cached invite preview goes stale
- Where: queries.ts:29-30 (staleTime Infinity from queryDefaults); mutations.ts:73-76 (`removeMember` does not invalidate ["invites"]); JoinScreen.tsx:25
- Trigger: (a) link reset or group deleted after a non-member previewed it, then the link is reopened (non-members get no ping); (b) join by link, leave the group, reopen the link while realtime is off or the ping was missed (a ping would invalidate it, sync.ts:17).
- Impact: (a) a live "Join group" button that fails with a bare "Not found", and the card stays because `g` is still set; (b) "You're already in", "Open group" leads to a not-found group and no Join button.
- Confidence: high for (a), medium for (b)
- Fix idea: `staleTime: 0` on the invite query, and show the dead-link state on NOT_FOUND from preview or join.

### [low] Invite is lost when the stored session has expired
- Where: JoinScreen.tsx:17; apps/mobile/src/app/_layout.tsx:41-45
- Trigger: expired/revoked token, open a join link: the screen consumes the remembered code on mount, then the preview returns 401 and signs out.
- Impact: after signing in the user lands on home, not on the invite.
- Confidence: high
- Fix idea: takeJoin only once the preview has succeeded.

### [low] Signed-out invite is held only in memory
- Where: apps/mobile/src/state/pendingJoin.ts:4
- Trigger: signed out, open a link, switch to the mail app for the 6-digit code, Android kills SplitGuys, reopen it and sign in.
- Impact: no join screen; the link has to be tapped again.
- Confidence: medium
- Fix idea: persist the pending code in AsyncStorage with a short expiry.

### [low] Cold start from a link while signed in replays it before the navigator exists
- Where: apps/mobile/src/app/_layout.tsx:41-47
- Trigger: app killed, signed in, tap a join link, token loads before the fonts. +native-intent remembered the code; this effect takes it and calls `router.push` while RootStack still returns null, on top of the router opening the same initial URL.
- Impact: possibly two join screens (Back after joining returns to the invite), or the push is silently dropped (harmless).
- Confidence: low (not reproduced on device)
- Fix idea: run the effect only when `ready`, and skip the replay for the initial URL when already signed in.
