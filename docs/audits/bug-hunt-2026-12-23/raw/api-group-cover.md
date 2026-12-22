# api-group-cover: API route /api/groups/[id]/cover (GET, POST, DELETE) and the code it calls

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [medium] Web cover uploads keep EXIF GPS and device metadata, visible to every member
- Where: apps/web/src/server/features/Groups/coverService.ts:39-44 (bytes stored as received); apps/web/src/components/GroupCoverPanel.tsx:18-23 and ReceiptUploader.tsx (raw File sent); apps/mobile/src/features/expenses/receipt.ts:30-33 (mobile fallback sends the original)
- Trigger: a member picks a phone photo with location EXIF on web as the cover. Any other member, including someone who joined later by invite link, opens or saves /api/groups/:id/cover.
- Impact: the photo's GPS coordinates (often the uploader's home for a "home" group) are disclosed. Mobile normally re-encodes; web never does. The same path serves receipts.
- Confidence: high (no stripping anywhere in the chain)
- Fix idea: strip the JPEG APP1 / PNG eXIf / WebP EXIF chunks on the server before saveFile (covers all clients).

### [low] Cover change can land on a group that was just deleted
- Where: apps/web/src/server/features/Groups/coverService.ts:19-23
- Trigger: POST or DELETE cover runs at the same time as DELETE /api/groups/:id. requireMember reads deleted_at without locking the groups row (FOR SHARE OF m only), the delete commits, then the UPDATE (no deleted_at condition) still runs.
- Impact: a deleted group gets a new or removed cover and an "updated the group" activity after "deleted the group", contradicting docs/server/features/Groups.md:48. updateGroup (groupsService.ts:59-64) has the same pattern.
- Confidence: medium (traced; narrow window)
- Fix idea: add AND g.deleted_at IS NULL to the UPDATE and throw notFound() when no row comes back.

### [low] A failed or ambiguous COMMIT can delete the file the database now points to
- Where: apps/web/src/server/features/Groups/coverService.ts:46-50 (with db/client.ts withTx)
- Trigger: the connection drops after Postgres applied COMMIT but before the acknowledgement arrives. withTx rejects and the catch deletes the new key, although groups.cover_key already references it.
- Impact: the cover is permanently 404 (broken image for all members) until replaced; the previous file is also orphaned. Receipts have the same shape.
- Confidence: low (rare infrastructure failure)
- Fix idea: in the catch, delete the new file only if groups.cover_key is not that key (otherwise leave an orphan).

### [low] Every storage failure on GET is reported as 404 and never logged
- Where: apps/web/src/server/features/Groups/coverService.ts:67
- Trigger: Blob outage, rotated or wrong BLOB_READ_WRITE_TOKEN, or disk permission error while reading a cover.
- Impact: all covers show as missing with 404 and nothing in the server logs, so the outage cannot be diagnosed. Only the "file replaced meanwhile" case was meant to be 404.
- Confidence: high
- Fix idea: console.error the caught error before throwing notFound() (or map only ENOENT / blob-not-found to 404).

### [low] Mobile group settings hides cover errors behind an older unrelated error
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:40
- Trigger: "Add by email" fails (for example already a member), then a cover upload or removal fails (offline server, 429, 415).
- Impact: err = add.error ?? ... ?? upCover.error ?? rmCover.error keeps showing the old add-member message; the cover failure is never shown.
- Confidence: high
- Fix idea: show cover errors in their own Text under the cover buttons, or reset the other mutations before each action.

### [low] Web cover panel keeps a stale error after a later action succeeds
- Where: apps/web/src/components/GroupCoverPanel.tsx:13,27
- Trigger: a Replace upload fails (upload.error set), then Remove succeeds; or an invalid file sets `problem`, then Remove succeeds.
- Impact: the old error stays under the now-updated panel.
- Confidence: high
- Fix idea: upload.reset() and setProblem(null) in askRemove's confirm.

### [low] Offline cover upload or removal spins with no message and is lost on restart
- Where: packages/api-client/src/react/mutations.ts:60-64 (not in QUEUED, default networkMode "online"); GroupCoverPanel.tsx:34; GroupSettingsScreen.tsx:81
- Trigger: device offline, pick a cover. React Query pauses the mutation: the button shows "Uploading…" / a spinner indefinitely; closing the app or reloading drops it.
- Impact: the user believes the photo is uploading; it silently never arrives. No "needs a connection" state, unlike mobile comments.
- Confidence: medium (React Query default behaviour; not run)
- Fix idea: networkMode "always" for these two mutations so they fail at once with the network error.

## Checked, no issue found
Auth and membership checks on all three methods (strangers and removed members get 404, access checked before the body is read), CSRF/origin check, UUID param validation, rate limits, size and magic-byte checks, nosniff/CSP on served bytes, server-generated storage keys (no traversal), concurrent replace (FOR UPDATE returns the previous key), ?v= cache busting, query invalidation and activity ping, coverUrl in lists and detail.
