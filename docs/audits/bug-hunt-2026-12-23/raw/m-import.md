# m-import: Mobile /import route (apps/mobile/src/app/import.tsx, src/features/import)

### [medium] "Choose a different file" stays active during an import and silently detaches it
- Where: apps/mobile/src/features/import/ImportScreen.tsx:78-79 (button), :50 (`run.reset()`), :54-56 (per-call onSuccess)
- Trigger: tap "Import N items", then tap "Choose a different file" and pick a file while the request is still running (only `preview.isPending` drives the button).
- Impact: `run.reset()` detaches the observer: no toast, no navigation, no error, though the server still creates the group and mails invites.
- Confidence: high
- Fix idea: add `disabled={run.isPending}` to the choose button.

### [medium] "Balances will match Splitwise exactly" shows when a whole currency was skipped
- Where: packages/core/src/splitwiseCsv.ts:99 (unsupported currency returns before the Total balance row is stored at :103), :129 (checkTotals only walks stored totals); apps/web/src/server/features/Import/importService.ts:56; ImportScreen.tsx:101-102
- Trigger: an export holding rows in a currency `isCurrency` rejects, next to supported ones. Its rows and its "Total balance" row are all skipped, so there is nothing to compare. A file with no Total balance row also gives `totalsMatch: true`.
- Impact: green check mark although that currency's balances are dropped from the import; only the small "Skipped N row(s)" line hints at it.
- Confidence: high
- Fix idea: make totalsMatch false when any row was skipped for currency, or when there are rows but no totals.

### [medium] No size check before reading any picked file into memory
- Where: apps/mobile/src/features/import/ImportScreen.tsx:42-46
- Trigger: the picker allows `*/*`. Pick a large file (video, zip), or a CSV over the server's 2,000,000-character cap (packages/validator/src/imports.ts:5).
- Impact: a huge file is copied to cache, read whole into a JS string and serialised to JSON, so the app can freeze or be killed for memory. A file just over the cap only says "Invalid request" (or "Request body is too large" past 3 MB), which tells the user nothing.
- Confidence: medium (missing guard traced; crash size not tested)
- Fix idea: before `fetch(a.uri)`, reject when `a.size` is over the limit, with a plain "This file is too large" message.

### [low] Offline, preview and import spin forever, and a paused import runs later unannounced
- Where: packages/api-client/src/react/mutations.ts:86-87 (not queued; mutations keep the default `networkMode: "online"`), apps/mobile/src/state/queryClient.ts:15; ImportScreen.tsx:51, :54
- Trigger: go offline, then pick a file or tap Import.
- Impact: the mutation is paused, so the button shows a spinner with no "no connection" message. If the user taps Back, the paused import still fires on reconnect (if the app is still running) and the group appears with no toast.
- Confidence: high for the spinner, medium for the later run
- Fix idea: `networkMode: "always"` for these two, so they fail at once with the NetworkError message.

### [low] A large import that takes over 30 s is reported as a connection failure although it succeeds
- Where: packages/api-client/src/client.ts:65 (30 s default, not overridden for import); apps/web/src/app/api/import/splitwise/route.ts (`maxDuration = 60`); importService.ts writes rows one at a time
- Trigger: a file with a few thousand rows, or a slow database.
- Impact: "Can't reach the server. Check your connection." while the server commits. Tapping Import again gives "You've already imported this file" with no link to the group (the preview's `alreadyImported` was null).
- Confidence: medium (row count needed to exceed 30 s not measured)
- Fix idea: give the import request a timeout above `maxDuration`, and refresh the preview on 409.

### [low] Form passes client checks that the server rejects with a generic or late error
- Where: packages/core/src/importPicks.ts:15-21; ImportPeopleList.tsx:34-36 (no maxLength on Name); packages/validator/src/imports.ts:10-20
- Trigger: an email the client regex accepts but zod's `email()` rejects (e.g. "a@b.c"), a Name over 100 characters, a CSV with only one person column (`people` min 2), or the same email on two "Someone new" rows.
- Impact: Import is enabled, then fails with "Invalid request" (no field named), or for the duplicate email "Two people in the file are matched to the same person".
- Confidence: high
- Fix idea: validate picks in `picksProblem` with the zod schema plus a unique-email check.

### [low] Picker errors are unhandled and the button is not locked while picking/reading
- Where: apps/mobile/src/features/import/ImportScreen.tsx:40-46, :79 (`void choose()`)
- Trigger: double-tap "Choose file" (a second `getDocumentAsync` rejects while one is in progress), or the copy to cache fails.
- Impact: unhandled promise rejection with no message. While a large file is being copied and read there is no spinner and the button can be tapped again.
- Confidence: medium
- Fix idea: try/catch around the whole of `choose` and a `reading` busy flag.

### [low] Group name suggestion is wrong for re-downloaded or non-ASCII filenames
- Where: packages/core/src/importPicks.ts:9-10
- Trigger: "goa_2026-12-13_export (1).csv" (name of a second download), or "été-trip.csv".
- Impact: suggests "Goa 2026 12 13 Export (1)"; `\b\w` is ASCII-only, giving "éTé Trip".
- Confidence: high
- Fix idea: allow ` (n)` in the suffix regex and capitalise with `/(^|\s)\p{L}/gu`.

## Checked, nothing found
Back button and Sheet dismiss (`onRequestClose`), keyboard handling (Screen and Sheet avoid it, taps persist), dark-mode tokens,
`file://` reading through expo's fetch, double submit (button loading + server advisory lock and hash), server authz on picked
friends, invalidation after import, stale picks between files.
