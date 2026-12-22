# web-import: web page /import (page.tsx, ImportView, ImportPeople, ImportGuide, core importPicks.ts)

### [high] "Balances will match Splitwise exactly" shown while rows in an unsupported currency are dropped
- Where: packages/core/src/splitwiseCsv.ts:99 (currency check runs before the "Total balance" check at :103), :121-135 (checkTotals only checks the totals that were kept); apps/web/src/server/features/Import/importService.ts:56; apps/web/src/views/ImportView.tsx:82-86
- Trigger: a file with rows in a currency outside the 30 in core/currencies.ts (VND, TWD, PKR, NPR, LKR, EGP, RUB ...). Verified with bun: one INR row plus one VND row, with a total row for each, gives 1 row, 2 skipped, 0 total differences; a VND-only file gives 0 rows, 0 differences.
- Impact: that currency's rows and its total row are both skipped, so the preview shows the green check "Balances will match Splitwise exactly" and the user imports with those debts missing. An all-unsupported file shows "0 expenses and 0 payments" plus the same green check, with the button still enabled. (A file with skipped rows and no "Total balance" row also shows the check.) Only the first 5 skipped rows are listed (ImportView.tsx:86), with no "and N more".
- Confidence: high
- Fix idea: totalsMatch = no skipped money rows and no checkTotals differences; disable the button when expenses + payments is 0.

### [medium] Re-choosing the same file does nothing, so a failed preview cannot be retried
- Where: apps/web/src/views/ImportView.tsx:62 (file input value is never cleared; there is no retry button)
- Trigger: preview fails (network error, 429, 500), or the user fixes and re-saves the file under the same path; they click "Choose a different file" and pick it again.
- Impact: the browser fires no change event, so nothing happens. The user has to drag and drop or reload the page.
- Confidence: high
- Fix idea: in onChange, set e.target.value = "" after reading files[0].

### [medium] No loading state while the file is being checked; offline it waits silently
- Where: apps/web/src/views/ImportView.tsx:33-40, :57-64 (preview.isPending is only used to hide the error)
- Trigger: choose a large file or use a slow connection, or choose a file while offline (the mutation is paused by React Query's default networkMode "online").
- Impact: only the file name changes; there is no spinner or message until the request finishes, or for as long as the browser stays offline. Offline, the Import button likewise spins indefinitely with no explanation, and the import fires later on reconnect.
- Confidence: high
- Fix idea: show "Checking your file..." while preview.isPending, and an offline message (useOnline) when paused.

### [medium] A large import reports "Couldn't reach the server" although the server creates the group
- Where: packages/api-client/src/client.ts (30 s default abort; apps/web/src/lib/api.ts:21 sets no override; the abort is at client.ts:65-67 and becomes NetworkError at :82) vs apps/web/src/app/api/import/splitwise/route.ts (maxDuration = 60); apps/web/src/views/ImportView.tsx:19-20, :42-45, :94
- Trigger: a file with thousands of rows (several queries per row in one transaction, plus invites) takes more than 30 s.
- Impact: the client aborts and shows a network error while the server commits. The mutation's list invalidation does not run. Retrying returns 409 "You've already imported this file" with no link to the group, because preview.data.alreadyImported is still null.
- Confidence: medium (depends on database latency)
- Fix idea: give the import request a timeout above 60 s, and on ALREADY_IMPORTED or a network error re-run the preview so the "Open that group" link appears.

### [low] An email the page accepts can be rejected by the server as a bare "Invalid request"
- Where: packages/core/src/importPicks.ts:17 (loose regex) vs packages/validator/src/common.ts:39 (z.email) and :44 (Name max 100); importPicks.ts:27 (empty name falls back to the email)
- Trigger: a "new" person with email a@b.c, a..b@x.com or josé@x.com (verified with bun: picksProblem passes, the Email schema rejects), or a cleared name field with an email longer than 100 characters.
- Impact: the button is enabled, the POST returns 400 "Invalid request", and nothing says which person or field is wrong.
- Confidence: high
- Fix idea: validate with the same zod schemas in picksProblem and name the person.

### [low] Group name from the file name capitalises letters after accents and apostrophes
- Where: packages/core/src/importPicks.ts:9-10 (ASCII-only \b\w)
- Trigger: "müller's-flat.csv" gives "MüLler'S Flat" (verified with bun). Affects web and mobile.
- Impact: garbled default group name, saved as is unless the user edits it.
- Confidence: high
- Fix idea: capitalise with /(^|\s)(\p{L})/gu.

### [low] Over-size files get a generic error
- Where: apps/web/src/views/ImportView.tsx:33-35; packages/validator/src/imports.ts:5
- Trigger: a CSV over 2,000,000 characters.
- Impact: the message is only "Invalid request" (or "Request body is too large" past 3 MB), with no mention of the file size.
- Confidence: high
- Fix idea: check f.size before reading and show a clear message.

### [low] Choosing another file during an import drops the running import's feedback
- Where: apps/web/src/views/ImportView.tsx:38 (run.reset()), :62 (input stays enabled while run.isPending)
- Trigger: click Import, then choose or drop a second file before it returns.
- Impact: the first import still happens, but its toast and redirect are skipped (the observer was reset) and the button re-enables for the new file.
- Confidence: high
- Fix idea: ignore choose() while run.isPending.

### [low] The file picker has no visible keyboard focus
- Where: apps/web/src/views/ImportView.tsx:57-63
- Trigger: tab to step 2 with the keyboard.
- Impact: focus lands on the visually hidden (sr-only) input and the drop zone shows no focus ring.
- Confidence: medium
- Fix idea: add has-[:focus-visible] ring classes to the label.
