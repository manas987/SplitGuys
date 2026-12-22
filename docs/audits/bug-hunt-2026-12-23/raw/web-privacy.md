# web-privacy: apps/web/src/app/privacy/page.tsx (PrivacyView) claims vs code

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [high] Web receipt and cover uploads keep EXIF/GPS metadata, served to all group members; location collection undisclosed
- Where: apps/web/src/components/ReceiptUploader.tsx:19-26 (raw File passed on), apps/web/src/server/storage.ts:28-43 (bytes stored as-is), apps/web/src/server/features/Receipts/receiptsService.ts:16-22; apps/web/src/views/PrivacyView.tsx:25-32; docs/ops/play-store.md:80 ("Not collected: location")
- Trigger: a user uploads, on the web, a phone JPEG taken at home with location tagging on (receipt, or group cover via GroupCoverPanel which reuses the uploader). The Android fallback at apps/mobile/src/features/expenses/receipt.ts:30-33 also sends the original when re-encoding fails.
- Impact: any group member can download the image and read GPS coordinates, capture time and device model. The policy never says this data is collected or shared.
- Confidence: high for the web path (traced: no re-encode or strip anywhere)
- Fix idea: strip EXIF server-side in the shared upload path (before saveFile).

### [medium] "Resend: sending sign-in code emails" is incomplete: invite emails and data about non-users are not disclosed
- Where: apps/web/src/views/PrivacyView.tsx:21-27, :37, :43; apps/web/src/server/mail/invite.ts:49-72; apps/web/src/server/features/shared/users.ts:35-40
- Trigger: A adds bob@x.com (no account) as friend, group member or import participant. A users row with Bob's email and the name A typed is created, and both plus A's name and the group name are sent to Resend.
- Impact: the policy says Resend only sends sign-in codes and "Why" lists only sign-in codes; it never says that people who have not signed up are stored and emailed, or how long (indefinitely; they can only delete by first signing up).
- Confidence: high
- Fix idea: add "email addresses and names of people you invite; Resend also sends invitations".

### [medium] Retention claim for rate-limit records is false: invite records hold an email address for 7 days
- Where: apps/web/src/views/PrivacyView.tsx:28, :47; apps/web/src/server/mail/invite.ts:15, :56
- Trigger: any invite writes rate_limits key `invite-to:<email>` with a 7-day window.
- Impact: the policy promises at most 1 hour (IP, email) or 24 hours (wrong-code counts).
- Confidence: high
- Fix idea: state "up to 7 days for invitation limits" (or hash the address and still state it).

### [medium] Account deletion leaves the `invite-to:<email>` rate-limit record although /delete-account says email records are deleted
- Where: apps/web/src/server/features/Me/deleteAccount.ts:44; apps/web/src/views/DeleteAccountInfoView.tsx:29; apps/web/src/server/mail/invite.ts:56
- Trigger: an invited person signs up and deletes the account within 7 days of the invite.
- Impact: their plaintext address stays in rate_limits (swept only after reset_at), contrary to "Rate-limit records with your email address" being deleted.
- Confidence: high
- Fix idea: add `invite-to:${email}` to the clearKeys list.

### [medium] Ably is a third party that clients connect to directly, but it is not listed
- Where: apps/web/src/views/PrivacyView.tsx:40-45; packages/api-client/src/react/sync.ts:5,19; apps/web/src/server/features/Realtime/handlers.ts; apps/web/src/server/realtime/ably.ts:36-59
- Trigger: any signed-in web or Android session with ABLY_API_KEY configured opens a WebSocket to Ably.
- Impact: Ably receives the device IP address and the user's account id (clientId/channel `user:<id>`); "Who else handles it" lists only Vercel, Neon, Vercel Blob, Resend.
- Confidence: high (code); applies only where Ably is configured
- Fix idea: add "Ably: live sync (your IP address and account id)".

### [medium] Android app has no link to the privacy policy
- Where: apps/mobile/src (no "/privacy" reference or "Privacy" link in any screen; the only links are web: (auth)/layout.tsx:30, LandingView.tsx:14, DownloadView.tsx:36)
- Trigger: open the Android app, look on login or Account for the policy.
- Impact: Google Play's User Data policy requires the privacy policy to be reachable inside the app as well as on the store listing; review can reject.
- Confidence: high that the link is missing; medium that Play would enforce
- Fix idea: add a "Privacy policy" row on Account (and on login) opening `<web origin>/privacy`.

### [medium] Play "Data safety" doc says account deletion removes receipts; code and public pages keep them
- Where: docs/ops/play-store.md:79; apps/web/src/server/features/Me/deleteAccount.ts (no receipts/storage deletion); apps/web/src/views/DeleteAccountInfoView.tsx:33
- Trigger: user with uploaded receipts deletes the account; the receipts rows and files remain (including receipts on expenses nobody else shares a view of any longer, and on soft-deleted expenses).
- Impact: an owner copying this answer into Play Console makes a false declaration.
- Confidence: high
- Fix idea: change the doc to "receipts on shared expenses stay".

### [low] Cookies and on-device storage are not mentioned
- Where: apps/web/src/views/PrivacyView.tsx (no cookie/storage text); apps/web/src/server/http/cookies.ts:9; apps/web/src/components/AppShell.tsx:30 (`sg_sidebar`, 1 year); apps/web/src/app/providers.tsx:18 and apps/mobile/src/state/queryClient.ts:24 (ledger cached in localStorage/AsyncStorage)
- Trigger: a signed-in user reads the policy; on web their names and ledger are persisted unencrypted in localStorage.
- Impact: a public policy that says nothing about cookies or the local copy of financial data, relevant on shared computers.
- Confidence: high
- Fix idea: one "Cookies and device storage" paragraph.

### [low] Group cover photos are not disclosed; camera/photo statement names only receipts
- Where: apps/web/src/views/PrivacyView.tsx:25-27, :47-48; apps/mobile/src/features/groups/GroupSettingsScreen.tsx:52-54; apps/web/src/server/features/Groups/coverService.ts:41
- Trigger: a member sets a group cover from camera or library.
- Impact: "asks for camera or photo access only when you attach a receipt" is false, and cover images are missing from "What we collect" and from "People in your groups can see".
- Confidence: high
- Fix idea: say "receipt and group cover photos".

## Checked, no issue
Code hashing and 10-minute expiry; 30-day sessions stored hashed; no passwords; no analytics/ad SDKs in either package.json; other users' emails not returned (PUBLIC_COLS); fonts self-hosted; FX provider receives no user data; Blob store private; delete-account flow and "Deleted user" anonymisation of name/email; page renders with no rendering bug found (static server component, public in proxy, title set).
