# api-expense-receipt: POST/DELETE /api/expenses/[id]/receipt

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. Traced in code; nothing was run against a database.

### [medium] Uploaded photos keep EXIF metadata (GPS) and are served to every group member
- Where: apps/web/src/server/features/Receipts/receiptsService.ts:21-25,49 (bytes stored as received); apps/web/src/components/ReceiptPanel.tsx:20-25 and ReceiptUploader.tsx:22-27 (original File sent); apps/mobile/src/features/expenses/receipt.ts:27-30 (fallback sends the original)
- Trigger: a user attaches, on the web, a phone JPEG that has GPS EXIF (for example a bill photographed at home). Another member opens the full-size image and saves it.
- Impact: the capture location, time and device model are disclosed to everyone who can see the expense. Mobile's normal path re-encodes the image; web and the mobile fallback do not.
- Confidence: high (no stripping anywhere on the server or web path)
- Fix idea: strip EXIF/XMP server-side (keeping orientation), or re-encode through a canvas on web before upload.

### [medium] Web add/edit modal: a chosen receipt cannot be removed, so a rejected upload traps the form
- Where: apps/web/src/components/ExpenseComposer.tsx:161 (only `onFile={setReceipt}`, no clear control); apps/web/src/components/AddExpenseModal.tsx:48-72
- Trigger: attach a file the server rejects (e.g. a HEIC renamed .jpg gives 415; or the 31st upload in an hour gives 429), then press Save. The expense is created, the upload fails and the modal stays open with only the raw upload error.
- Impact: every further Save retries the same file. The receipt cannot be removed, only swapped. Cancel then asks "Discard this expense? What you typed will be lost", although the expense is already saved, so the user may believe it was not and add it again.
- Confidence: high
- Fix idea: add a remove button for the picked file, and after `setMine` say "Saved, but the receipt didn't upload" (mobile already does).

### [low] Offline receipt upload/remove is silently paused and lost if the app or tab closes
- Where: packages/api-client/src/react/offline.ts:32 (`uploadReceipt`/`deleteReceipt` not in `QUEUED`), :248-249 (only queued mutations are persisted); callers ReceiptPanel.tsx:14-25, apps/mobile/src/features/expenses/ExpenseDetailScreen.tsx:79-82
- Trigger: while offline, tap "Add receipt" (or confirm "Remove receipt") on a saved expense, then close the app before reconnecting.
- Impact: React Query's default `online` network mode pauses the mutation. The button just spins (remove shows nothing), no offline message appears, and the action is discarded on restart.
- Confidence: high
- Fix idea: use `networkMode: "always"` for these two so they fail at once with a network error, or disable them offline with a hint.

### [low] An ambiguous COMMIT failure deletes the file that the committed row points to
- Where: apps/web/src/server/features/Receipts/receiptsService.ts:42-45
- Trigger: Postgres applies the COMMIT but the connection drops before the reply (Neon reset or suspend), so `withTx` rejects.
- Impact: the catch deletes `key` although the receipts row now references it. The receipt is broken (GET returns 404) until re-uploaded, and the previous file is left orphaned. Also, if `deleteFile` itself throws here, it replaces the original error (a 409 becomes a 500).
- Confidence: medium (narrow window)
- Fix idea: `deleteFile(key).catch(log)`, and delete only after confirming no row has `storage_key = key`.

### [low] Upload/remove check writability without a lock, so a concurrent delete or member removal does not win
- Where: apps/web/src/server/features/Receipts/receiptsService.ts:22,32-41 (check outside the tx, not repeated inside), :51-55
- Trigger: the expense or group is deleted, or the uploader is removed from the group, between the `requireWritable` call and the insert or delete (the window includes the whole blob upload, up to 4 MB).
- Impact: a receipt is attached to or removed from a soft-deleted expense, or changed by a just-removed member, contrary to the "live expense" rule (B-13).
- Confidence: high
- Fix idea: call `requireWritable(c, id, me, { live: true, lock: true })` inside the transaction for both upload and remove.

## Checked with no finding
route() ordering (origin/CSRF, auth, per-user rate limit, uuid params); Content-Length and file-size caps; magic-byte sniffing and nosniff serving; server-made storage keys (no traversal); private blob store; replace/old-file cleanup; concurrent uploads (documented 409); authorisation for group, non-group and removed members; deleted expense/group checks on the non-racing path; DB constraints; API client multipart and timeout; cache invalidation; mobile picker resize, permission and cancel paths.
