# api-import-splitwise: API route `/api/import/splitwise` and the server/core code it calls

### [high] Rows in unsupported currencies are dropped, yet preview says balances will match Splitwise exactly
- Where: packages/core/src/splitwiseCsv.ts:99 (`!isCurrency(code)` skip runs before the `Total balance` branch); apps/web/src/server/features/Import/importService.ts `totalsMatch: checkTotals(f).length === 0`; apps/web/src/views/ImportView.tsx and apps/mobile/src/features/import/ImportScreen.tsx render the green line from it
- Trigger: A trip export with USD rows plus VND (or TWD, CZK, HUF, RUB, LKR, NPR, PKR...) rows. Both the VND expenses and the VND Total balance row are skipped, so checkTotals has nothing to compare. Reproduced with bun test: skipped = 2 VND lines, checkTotals = [].
- Impact: UI shows 'Balances will match Splitwise exactly.' and the import succeeds with whole currencies of debts missing; only a small muted 'Skipped N row(s)' line hints at it.
- Confidence: high
- Fix idea: Set totalsMatch=false (and name the currencies) when any row was skipped for currency, or refuse the import.

### [medium] Client gives up after 30 s while the server is allowed 60 s, so a successful big import looks like a failure
- Where: packages/api-client/src/client.ts:65 (`timeoutMs ?? 30_000`; apps/web/src/lib/api.ts and apps/mobile/src/state/api.ts do not override); apps/web/src/app/api/import/splitwise/route.ts:5 (`maxDuration = 60`)
- Trigger: Import of a few thousand rows that takes 30-60 s.
- Impact: UI says it couldn't reach the server, then the server commits anyway (group created, invites mailed). Money queries are not invalidated; retry returns 409 ALREADY_IMPORTED with no link from that error.
- Confidence: high
- Fix idea: Give the import call a timeout above maxDuration (e.g. 70 s).

### [medium] No row limit: large exports cannot finish inside the function timeout (known in roadmap-v3, not in backlog)
- Where: apps/web/src/server/features/Import/importService.ts:105 `for (const r of f.rows)` -> writeExpense (2 sequential queries per row, one transaction); packages/validator/src/imports.ts allows 2,000,000 chars
- Trigger: A file with several thousand rows or more (2 MB can hold about 40,000).
- Impact: 504 / killed function, whole import rolled back, every retry fails the same way while holding a pool connection; no message telling the user the file is too big.
- Confidence: medium
- Fix idea: Batch the inserts with unnest, or reject above a tested row count with a clear 400.

### [medium] Parser does not bound the number of people columns, so a crafted 2 MB file exhausts CPU and memory
- Where: packages/core/src/splitwiseCsv.ts:93 (`const people = head.slice(5)`; `people.map(...)` per row); the max(50) check is only on the `people` input and the count comparison happens after parsing
- Trigger: Authenticated POST with a header holding ~500,000 comma-separated names followed by many short rows with a valid currency (`,,,,USD`). Parsing is rows x people with an array allocated per row. Affects this route and preview.
- Impact: Function runs out of memory or time; on a shared instance this can take down other users' requests. 20 imports + 60 previews per hour per account.
- Confidence: high
- Fix idea: Throw in parseSplitwiseCsv when head.length - 5 > 50 (also gives preview a clear message instead of the import's generic 'Invalid request' for >50 people).

### [medium] Import takes no user locks, so it can race account deletion and leave an unsettleable debt on a deleted user
- Where: apps/web/src/server/features/Import/importService.ts:61 `resolve` (areFriends / findOrInvite) and `INSERT INTO group_members`; writeExpense is called directly, bypassing lockEligible; apps/web/src/server/features/Me/deleteAccount.ts
- Trigger: Friend F runs delete account (row locked FOR UPDATE, exclusive user lock, ledger shows zero). Before it commits, the importer's tx passes areFriends(F) on the old snapshot, then blocks on the group_members FK check; after delete commits it continues without re-checking status.
- Impact: A deleted user is a member of the new group with a nonzero balance that nobody can settle (new payments to a deleted user are not eligible). Narrow window.
- Confidence: medium
- Fix idea: lockUsers(c, ids) shared and re-check that no id has status 'deleted' (and friendship still exists) before inserting members.

### [medium] Duplicate guard is defeated by simply downloading the export again
- Where: apps/web/src/server/features/Import/importService.ts:19 `hashOf` hashes the whole file, including the `Total balance` rows that carry the export date
- Trigger: Import, then re-export the unchanged group from Splitwise on a later day (for example after the timeout error above) and import it.
- Impact: A second group with the same history; balances between friends are doubled.
- Confidence: high
- Fix idea: Hash only the parsed expense rows and people, not the Total balance rows.

### [low] A real expense named 'Total balance' is silently discarded
- Where: packages/core/src/splitwiseCsv.ts:103 (`if (description === "Total balance") return void file.totals.set(code, ns)`)
- Trigger: A row with a date, a cost and the description exactly 'Total balance'.
- Impact: Not imported and not listed in skipped; its nets are overwritten by the real totals row, leaving only the generic mismatch warning.
- Confidence: high
- Fix idea: Treat it as a totals row only when the cost and category cells are blank.

### [low] ALREADY_IMPORTED points at a group the user has left, and restoring a deleted import duplicates it
- Where: apps/web/src/server/features/Import/importService.ts:29 `existingImport` checks only `g.deleted_at IS NULL`; Groups restore does not look at `imports`
- Trigger: (a) Import, settle, leave the group, import or preview the file again. (b) Import, delete the group, import again, then restore the first group.
- Impact: (a) 409 forever and the 'Open that group' link is a 404. (b) Two live copies with doubled balances.
- Confidence: high
- Fix idea: Join group_members on the importer in existingImport.

### [low] A failure in sendInvites turns a committed import into a 500
- Where: apps/web/src/server/features/Import/importService.ts:128 `await sendInvites(db, me, invited, i.groupName)` after withTx; apps/web/src/server/mail/invite.ts runs rateLimit queries there
- Trigger: Database blip during the post-commit rate-limit upserts or the inviter lookup.
- Impact: Client gets 500 for an import that succeeded; retry gives 409; remaining invitees are never mailed (placeholders already exist).
- Confidence: high
- Fix idea: Wrap the call in catch-and-log.

### [low] A NUL byte in a description causes a 500
- Where: packages/core/src/splitwiseCsv.ts:113 description is not stripped of control characters; apps/web/src/server/features/Import/importService.ts writes it straight to expenses.description / details
- Trigger: CSV row whose description contains U+0000 (crafted or corrupted file). Preview succeeds.
- Impact: Postgres rejects the byte; import returns 500 INTERNAL instead of skipping the row or a 400.
- Confidence: high
- Fix idea: Strip \p{Cc} (other than newline) from description in the parser.

