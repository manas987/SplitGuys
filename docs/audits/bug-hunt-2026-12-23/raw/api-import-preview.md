# api-import-preview: POST /api/import/splitwise/preview (+ packages/core/src/splitwiseCsv.ts, web and mobile preview UI)

### [high] Rows in an unsupported currency are dropped, yet the preview says balances will match exactly
- Where: packages/core/src/splitwiseCsv.ts:100 (skip happens before the "Total balance" check at :103), checkTotals :121-134, apps/web/src/server/features/Import/importService.ts:56
- Trigger: A file with USD rows plus VND (or RUB, ARS, etc.; only 30 currencies are known) rows and their "Total balance" rows. Both the VND data rows and the VND totals row are skipped, so checkTotals never looks at VND. Reproduced: checkTotals returns [] with every VND row in `skipped`. Same if a totals row has an unreadable amount, or the file has no totals rows at all.
- Impact: `totalsMatch: true`, both UIs show the green "Balances will match Splitwise exactly" while a whole currency of debts is missing from the import.
- Confidence: high
- Fix idea: `totalsMatch` must also be false when any skipped row carries a non-zero amount (or an unsupported currency / unreadable totals row), and when a currency in rows has no totals row.

### [high] A crafted or wide CSV within the 2 MB cap hangs the server (no people cap, O(rows x people))
- Where: packages/core/src/splitwiseCsv.ts:93-101 (`people.map` per row, unbounded header), apps/web/src/server/features/Import/importService.ts:45
- Trigger: A header with about 500,000 `,a` columns followed by about 100,000 `,,,,USD` lines (under 2,000,000 chars): about 5e10 synchronous operations. Measured: 4000 columns x 4000 rows (52 KB) already takes 4 s, and cost grows quadratically with file size.
- Impact: Any signed-in user blocks a server instance until the function times out; the 60/h rate limit allows 60 such requests. The import route shares the parser.
- Confidence: high
- Fix idea: Reject in parseSplitwiseCsv when `people.length > 50` (the import schema's own maximum) before looping rows.

### [high] Quadratic regex on the decimal part of an amount
- Where: packages/core/src/splitwiseCsv.ts:69 (`.replace(/0+$/, "")`)
- Trigger: One cell `1.000…(many zeros)…01`. Measured: 100,000 zeros = 7.8 s, 50,000 = 1.3 s (quadratic); a 2 MB cell would run for tens of minutes.
- Impact: One request pins a server instance until timeout.
- Confidence: high
- Fix idea: Skip the cell if it is longer than about 30 chars before the regex.

### [medium] A real expense described "Total balance" is silently swallowed as the totals row
- Where: packages/core/src/splitwiseCsv.ts:103
- Trigger: Row `2026-01-05,Total balance,General,10.00,USD,5.00,-5.00` (someone named an expense that way).
- Impact: The expense is neither imported nor listed in `skipped`. If the real totals row follows, the preview says "Some rows couldn't be read" with nothing listed. Without it, this row becomes the "totals".
- Confidence: high
- Fix idea: Treat it as the totals row only when the Cost cell is empty.

### [medium] The skipped-row list is unbounded, so a junk file yields a huge response
- Where: packages/core/src/splitwiseCsv.ts:100, apps/web/src/server/features/Import/importService.ts:53
- Trigger: A valid header followed by about 1,000,000 `a` lines: every line becomes a `{line, reason}` entry, a response of tens of MB.
- Impact: Exceeds the Vercel response limit (opaque 500) and costs a lot of memory. The UIs only show the first 5.
- Confidence: medium
- Fix idea: Cap the returned `skipped` (e.g. 100) and send a total count; also cap the currency text echoed in `reason`.

### [medium] Preview approves files that the import then always rejects
- Where: apps/web/src/server/features/Import/importService.ts:36-58 vs packages/validator/src/imports.ts:19 and importService.ts:90-103
- Trigger: (a) more than 50 person columns: preview renders every picker, submit returns 400 "Invalid request"; (b) every row skipped (e.g. all unsupported currency): preview shows "Import 0 items" enabled with a green match, submit returns "Nothing to import"; (c) a multi-payer row whose positive nets are each under 1,000,000,000.00 but sum above it: computeShares throws AMOUNT_OUT_OF_RANGE and the whole import fails with a 422 naming no line.
- Impact: User fills in every person and email, then hits a dead end.
- Confidence: high
- Fix idea: Enforce the same limits in the parser/preview (people cap, zero rows is an error, skip rows whose summed amount is too large).

### [low] "Already imported" points to a group the user has left, and blocks re-import
- Where: apps/web/src/server/features/Import/importService.ts:28-33
- Trigger: Import a file, then leave the group (or be removed) while it still exists; preview the same file again.
- Impact: `alreadyImported` returns that group id; "Open that group" leads to not found, and the import button stays disabled (409 on the server too). It also reveals nothing else, but the user cannot recover.
- Confidence: high
- Fix idea: Join group_members on the current user in existingImport.

### [low] Web: choosing the same file again does nothing
- Where: apps/web/src/views/ImportView.tsx (file input `onChange`, `data-testid="import-file"`)
- Trigger: Preview fails (network, 429) or the user fixes and re-saves the file under the same name, then picks it again in the file dialog. The input's value was never reset, so no change event fires.
- Impact: No retry without reloading or picking another file first.
- Confidence: high
- Fix idea: `e.target.value = ""` after reading the file.
