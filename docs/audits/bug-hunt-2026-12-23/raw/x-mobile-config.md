# x-mobile-config: Mobile app config and platform

### [high] App Links will not verify for Play installs: assetlinks.json lists only the upload key
- Where: apps/web/public/.well-known/assetlinks.json:7; apps/mobile/app.config.ts:26,97-103; docs/ops/release-android.md:35
- Trigger: the AAB is published with Play App Signing (the documented plan), so Google re-signs the delivered APK with the app signing key. The only listed fingerprint (45:FF:…) is the upload certificate.
- Impact: autoVerify fails for every Play install; on Android 12+ invite links /join/<code> open in the browser, not the app. No step in play-store.md says to add the second fingerprint.
- Confidence: high (file and docs traced; Play Console itself not checked)
- Fix idea: after the first upload, add the App integrity "app signing key" SHA-256 to assetlinks.json, deploy, and add that step to play-store.md.

### [medium] No privacy policy link or text anywhere in the app
- Where: apps/mobile/src/features/account/AccountScreen.tsx:52-71 (no entry); apps/mobile/src/features/auth/AuthForm.tsx (none on sign-up)
- Trigger: any user or Play reviewer looks for the privacy policy in the app; no source file under apps/mobile/src mentions it.
- Impact: Play's User Data policy requires the link or text inside the app as well as in the Console; likely review rejection. play-store.md only covers the Console field.
- Confidence: high
- Fix idea: a "Privacy policy" row in Account (and a line on the login screen) that opens <web origin>/privacy.

### [medium] No way to report or block content or users (Play UGC policy)
- Where: apps/mobile/src/features/expenses/Comments.tsx:29-63; group names, cover photos and receipts in the same app; docs/ops/play-store.md:66
- Trigger: someone joins a group through an invite link and posts an abusive comment or cover image; others can only delete their own comments, with no report or block action.
- Impact: risk of rejection under Play's User Generated Content policy (reporting, blocking, accepted terms).
- Confidence: medium (depends on how Play classifies invite-only group content)
- Fix idea: "Report" (mailto with ids) and "Block/remove" actions plus a short terms line at sign-up.

### [medium] Queued offline writes still lost on 401 re-login after more than 7 days away (edge of fixed B-04)
- Where: packages/api-client/src/react/offline.ts:243-245 with packages/api-client/src/react/mutations.ts:22-26
- Trigger: add an expense offline, do not reopen for over a week, session is expired on return. restoreClient drops all cached queries (including `me`) but keeps the mutations; they replay and fail with 401; the same user signs in; `prev` is undefined so signedIn runs qc.clear().
- Impact: the unsynced expenses or payments are silently deleted. A CACHE_VERSION bump has the same effect.
- Confidence: high
- Fix idea: keep the `me` query (or a stored owner id) when dropping a stale cache.

### [low] Invite link opened with an expired session is forgotten
- Where: apps/mobile/src/features/join/JoinScreen.tsx:17
- Trigger: a token is stored but no longer valid; tap a /join link. JoinScreen mounts and calls takeJoin() at once, then the preview returns 401 and the app signs out.
- Impact: after signing in the user lands on Home, not the invite.
- Confidence: high
- Fix idea: call takeJoin() only once the preview has loaded (q.data).

### [low] Any non-network error on an invite says the link is dead, with no retry
- Where: apps/mobile/src/features/join/JoinScreen.tsx:22-27
- Trigger: preview returns 429 or 500/503.
- Impact: "This link doesn't work. It may have been reset, or the group was deleted" for a good link; the user asks for a new one. Only NetworkError gets "Try again".
- Confidence: high
- Fix idea: show the invalid state only for 404/400; otherwise the error with a retry.

### [low] CAMERA permission makes camera (and Wi-Fi) required hardware on Play
- Where: apps/mobile/app.config.ts:124-131 (no uses-feature override)
- Trigger: `aapt2 dump badging` of the release APK shows implied required android.hardware.camera and android.hardware.wifi.
- Impact: Play hides the app from devices without a rear camera or Wi-Fi feature (some Chromebooks, tablets), though photos are optional.
- Confidence: high
- Fix idea: config plugin adding <uses-feature android:required="false"> for camera and wifi.

### [low] Release permission list does not match the documented one
- Where: docs/ops/release-android.md:95
- Trigger: the merged release manifest also has ACCESS_WIFI_STATE (from a dependency).
- Impact: the documented release verification fails as written.
- Confidence: high
- Fix idea: add it to the doc, or block it in blockedPermissions after checking the camera picker.

## Checked with no finding
Cleartext config and API URL guard; dev-client scheme absent from the release manifest; allowBackup=false and SecureStore token; release signing plugin (debug fallback is documented); versionCode/versionName/targetSdk 36; splash; back handling on the expense form (usePreventRemove); NetInfo/AppState wiring; live sync lifecycle; in-app account deletion; no notifications in the app. Not run on a device. The merged manifest and APK inspected are the existing local build from 2026-12-22.
