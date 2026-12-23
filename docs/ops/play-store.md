# Google Play launch checklist

Android ships only through Google Play. How to build and sign the AAB is in [release-android.md](release-android.md). Items marked **TODO** need an owner decision.

## Blockers before production

1. **Backend URL.** The upload AAB must be built with `EXPO_PUBLIC_API_URL=https://<project>.vercel.app`, or the final domain. The build refuses http and local hosts.
2. **Privacy policy** at `https://<domain>/privacy` and the deletion page at `https://<domain>/delete-account`. The web agent is building both, and they must be live before you submit.
3. **Closed test**: 12 testers opted in for 14 continuous days (see below). This applies to personal developer accounts created after 13 Nov 2023.

## 1. Developer account

- [ ] Go to https://play.google.com/console/signup and choose a **personal** account. Pay the one-time **US$25** fee and complete identity verification, which needs a government ID and can take a few days.
- [ ] Verify a contact email and phone number. Your developer name and email are shown publicly on the store listing.

## 2. Create the app

- [ ] Play Console → **Create app**. Name: `SplitGuys`. Default language: English (US). Type: **App**. Price: **Free**. Accept the declarations.
- [ ] The package name is fixed at the first upload and can never change. It is `dev.splitguys.app`.
- [ ] Test and release → App integrity: keep **Play App Signing** on, so Google manages the app signing key. Our keystore is the upload key (see release-android.md).

## 3. Store listing (draft)

- **App name**: SplitGuys
- **Short description** (80 characters max, this one is 60): `Split bills with friends and groups. See who owes what, fast.`
- **Full description**:

  > SplitGuys keeps shared expenses simple. Add an expense in seconds, split it equally, by exact amounts, percentages or shares, and always see who owes whom.
  >
  > • Groups for trips, homes and couples, and one-to-one balances with friends
  > • Flexible splits: equally, by amounts, percentages, shares or adjustments
  > • Simplified debts: the fewest payments needed to settle up
  > • Record payments and settle up in a tap
  > • Attach a receipt photo to any expense
  > • Comments and an activity feed so everyone stays in the loop
  > • Light and dark themes
  >
  > Your data is sent over encrypted connections, and you can ask for your account to be deleted at any time.

- **Category**: Finance
- **Contact email**: the owner's personal Gmail (decided 2026-12-22). Enter it in Play Console; it is kept out of this public repo on purpose.
- **Website**: `https://<domain>` (optional)
- **Privacy policy**: `https://<domain>/privacy`

## 4. Graphics

| Asset | Spec |
|---|---|
| App icon | 512 × 512 PNG, 32-bit, up to 1 MB |
| Feature graphic | 1024 × 500 PNG or JPEG, no transparency |
| Phone screenshots | at least 2 (up to 8), PNG or JPEG, 16:9 or 9:16, each side 320–3840 px |

Capture screenshots from the emulator with the release build installed, signed in with seeded demo data, not real users:

```sh
adb exec-out screencap -p > home.png        # repeat for Groups, a group, the expense form, Settle up
```

The Medium Phone emulator produces 1080 × 2400 images, which meet the spec. Capture light mode, and optionally a dark mode set with `adb shell cmd uimode night yes`.

## 5. App content (Policy → App content)

- [ ] **Privacy policy**: `https://<domain>/privacy`.
- [ ] **Ads**: No ads.
- [ ] **App access**: Login is required. Sign-in is by emailed code, so reviewers can't receive one for a demo address. **Decided 2026-12-22: a shared Gmail inbox.** The owner creates a Gmail used only for Play review, signs it into SplitGuys once so the account exists, and puts the address + password in Play Console → App access with the note: "Enter this email in the app, then open the inbox and type the 6-digit code." No app code change. Keep its password out of this repo.
- [ ] **Content rating**: fill in the IARC questionnaire. Category: Utility/Productivity. Answer No to violence, sexual content, gambling and controlled substances. Users can talk to each other only through expense comments within groups, so answer Yes to "users can interact" if asked. The expected rating is Everyone / PEGI 3.
- [ ] **Target audience**: 18+. This avoids the Families policy, and the app is for adults sharing costs.
- [ ] **News app**: No. **Government app**: No. **Financial features**: none of the regulated ones (no loans, payments or crypto). The app only *records* who paid what, and no money moves through it.
- [ ] **Data safety** (below).

### Data safety answers

Does the app collect or share user data? **Yes, it collects. It does not share** (no third parties or analytics SDKs).

| Data type | Collected | Purpose | Optional? |
|---|---|---|---|
| Personal info → **Name** | Yes | App functionality, Account management | Required |
| Personal info → **Email address** | Yes | App functionality, Account management (sign-in codes by email) | Required |
| Financial info → **Other financial info** (expenses, amounts and payments the user enters) | Yes | App functionality | Required to use the app |
| Photos and videos → **Photos** (receipt and group cover images the user chooses to attach; metadata such as location is stripped on upload) | Yes | App functionality | Optional |
| Messages → **Other in-app messages** (expense comments) | Yes | App functionality | Optional |

- Processed ephemerally? No: the data is stored on our server.
- **Encrypted in transit**: Yes. All API traffic is https, and the release build refuses cleartext.
- **Users can request deletion**: Yes. In the app: Account → Delete account (confirmed with an emailed code, available once settled up). On the web: `https://<domain>/delete-account`, which is the **deletion URL** to enter in this form. Deletion removes the name, email, sessions, sign-in and invite-limit records, and group and friend memberships. Shared expenses stay, with the user shown as "Deleted user" (also in their activity and edit history), so other people's balances stay correct. Receipts and covers on shared expenses and groups stay with them (the privacy policy says so). Say this in the privacy policy too.
- Not collected: location, contacts, device IDs, analytics, crash logs, app activity.

## 6. Closed testing (required before production)

New personal accounts cannot publish to production until a **closed test** has had **at least 12 testers opted in for 14 continuous days**. After that, apply for production access from the Dashboard.

1. Test and release → Testing → **Closed testing** → Create track, or use the default "Alpha".
2. **Testers**: create an email list with 12 or more Google-account emails (Gmail or Workspace), or use a Google Group. Have 15 or more, because anyone who opts out during the 14 days resets the count below 12.
3. Upload the AAB (bump `versionCode` first) → add release notes → Review → **Start rollout to Closed testing**. The first review can take a few days.
4. Copy the **opt-in link** from the track's Testers tab and send it to the testers. Each tester opens it while signed in to the same Google account as on their phone, taps **Become a tester**, then installs from the Play Store link. A tester is counted only after opting in, so check the count in the Console.
5. Keep at least 12 testers opted in for 14 days. Ship a fix or two during the test, because the production application asks how testers engaged and what changed.
6. Dashboard → **Apply for production** and answer the questionnaire. Once approved: Production → Create release → upload or promote the AAB → staged rollout.

Internal testing (up to 100 testers, no review) can run in parallel for fast smoke tests, but it does **not** count toward the 14-day requirement.

## 7. Every release

- [ ] Bump `android.versionCode` in `apps/mobile/app.config.ts`, and bump `version` too for user-visible releases.
- [ ] Build: `EXPO_PUBLIC_API_URL=https://… bunx expo prebuild --platform android --clean --no-install && (cd android && ./gradlew bundleRelease)`.
- [ ] Verify the signature (release-android.md). Upload. Write release notes.

## Before the Play release (hunt 2026-12-23)

- **App Links (#56):** `apps/web/public/.well-known/assetlinks.json` lists only the upload key. Play re-signs installs with its **app-signing key**, so add that SHA-256 too (Play Console → Test and release → App integrity → App signing key certificate), or `/join/` links open the browser instead of the app.
- **User-generated content (#81, decision D3):** report/block users is planned **after launch**. Content is only visible to people you share a group or expense with (no public profiles, no strangers), which keeps the UGC exposure small for now.
- **Permissions:** camera, autofocus and Wi-Fi are declared `required="false"` (`apps/mobile/app.config.ts`).
