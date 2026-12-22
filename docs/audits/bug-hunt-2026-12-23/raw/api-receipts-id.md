# api-receipts-id: GET /api/receipts/[id] and the server code and image consumers behind it

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [medium] Mobile: the receipt is cropped to a 240 px strip and cannot be opened full size
- Where: apps/mobile/src/features/expenses/ReceiptImage.tsx:5; apps/mobile/src/features/shared/AuthImage.tsx:13 (`contentFit="cover"`); apps/mobile/src/features/expenses/ExpenseDetailScreen.tsx:75
- Trigger: open an expense with a tall (portrait) receipt photo on Android.
- Impact: only the middle band shows, so the header and total are usually cut off. There is no tap, zoom or open action, so the rest cannot be seen in the app. Contradicts docs/product/design-system.md:272 ("tap to open full screen"); web opens full size.
- Confidence: high
- Fix idea: make the image pressable, opening a full-screen modal with `contentFit="contain"` (same auth headers).

### [medium] Receipts uploaded from the web are served with their EXIF data, including GPS location
- Where: apps/web/src/components/ReceiptPanel.tsx:45 and ReceiptUploader.tsx:28 (original file sent); apps/web/src/server/features/Receipts/receiptsService.ts:22 (bytes stored as received); handlers.ts:30 (served as stored). Same fallback on mobile when re-encoding fails: apps/mobile/src/features/expenses/receipt.ts:29-32.
- Trigger: a member attaches a phone photo with location tags (for example a receipt photographed at home) through the web app; another group member downloads `/api/receipts/<id>`.
- Impact: the viewer learns the uploader's coordinates, capture time and device. Removed members with a share keep read access too. No EXIF handling exists anywhere in apps/ or packages/. Group covers use the same pipeline.
- Confidence: high (code path); whether a given photo carries GPS depends on the source device and browser.
- Fix idea: strip metadata segments server-side before `saveFile` (or re-encode on the web client through a canvas).

### [low] A removed receipt, or one seen before sign-out, stays viewable from the browser cache for an hour
- Where: apps/web/src/server/features/Receipts/handlers.ts:35 (`cache-control: private, max-age=3600`, no `Vary`, no revalidation)
- Trigger: view a receipt on a shared computer, sign out (or remove the receipt), then open the same `/api/receipts/<id>` URL from history within an hour.
- Impact: the browser answers from cache without asking the server, so no auth or existence check runs. The remove dialog says "The photo is deleted" (ReceiptPanel.tsx:19).
- Confidence: high (standard HTTP caching)
- Fix idea: `private, no-cache` with an ETag equal to the receipt id (check auth, then 304). The test at security/authz.upload.test.ts:67 pins the current value.

### [low] Mobile keeps receipt images in the on-disk image cache after sign-out and account deletion
- Where: apps/mobile/src/features/shared/AuthImage.tsx:13 (default `cachePolicy`, which is disk); apps/mobile/src/state/AuthProvider.tsx:31-35 (clears only the query cache; no `Image.clearDiskCache` anywhere)
- Trigger: view receipts, then sign out or delete the account.
- Impact: other people's receipt photos remain in app storage on the device. No UI shows them to the next user, so this is data at rest only.
- Confidence: medium (relies on expo-image's default policy)
- Fix idea: call `Image.clearDiskCache()` in `signOut` when not `expired`.

### [low] Every storage failure is reported as 404 and never logged
- Where: apps/web/src/server/features/Receipts/receiptsService.ts:74 (`.catch(() => { throw notFound(); })`); same pattern in Groups/coverService.ts:65
- Trigger: a rotated or invalid `BLOB_READ_WRITE_TOKEN`, a Blob outage or network error, or a disk permission error.
- Impact: every receipt shows as "not found" with nothing in the server logs, so the outage looks like data loss and goes unnoticed.
- Confidence: high
- Fix idea: map only missing-object (null result or ENOENT) to 404; let other errors reach `errorResponse`, which logs and returns 500.

### [low] Mobile receipt has no loading or error state
- Where: apps/mobile/src/features/shared/AuthImage.tsx:9-14
- Trigger: open an expense offline (cached data, image not cached), or with a stale receipt id after another device replaced the receipt (replacement sends no ping), or when the GET returns 404/500.
- Impact: a blank 240 px gap with no message or retry.
- Confidence: high
- Fix idea: add `onError` to show a placeholder with retry, and a placeholder while loading.

## Checked, no problem found
Authorization (`visibleTo`: share holder or current member; unknown and foreign ids give 404; removed-member read access is deliberate), UUID param validation, SQL parameterisation, storage key regex and path traversal, magic-byte typing with `nosniff`, `inline` disposition and site CSP, private Blob URL never exposed, soft-deleted expense/group read access (consistent with the detail view), replace/remove row-then-file ordering, service worker excluding `/api`, bearer header on mobile.
