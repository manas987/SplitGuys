# Import (server)

> Import a Splitwise "Export as spreadsheet" CSV as a new group: preview, map people, write in one transaction. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Import/handlers.ts` | `preview`, `run` (201); `PREVIEW_LIMIT` 60/h/user, `IMPORT_LIMIT` 20/h/user |
| `.../importService.ts` | `previewSplitwise`, `importSplitwise`, `resolve` (people → user ids), `hashesOf`, `existingImport` |
| `packages/core/src/splitwiseCsv.ts` | `parseSplitwiseCsv`, `checkTotals`, `swShares`, `swCategory` |
| `apps/web/src/app/api/import/splitwise/preview/route.ts` | POST preview |
| `apps/web/src/app/api/import/splitwise/route.ts` | POST import (`maxDuration = 60`) |

## How it works
### Preview
1. `parse(csv)`: core parser; a thrown parse error → 400 with its message.
2. Load me + my friends; for each person column suggest `me` / `user` when exactly one name matches (normalised: trim, lower, collapse spaces); ambiguous → `null`.
3. Return counts (expenses, payments), `skipped` rows with reasons, date range, Splitwise's own totals, `totalsMatch` (`checkTotals` empty and no skipped row carried money, e.g. an unsupported currency); `skipped` capped at 200 rows, and `alreadyImported` (group id if this file was imported by me into a non-deleted group I'm still in).

### Import
1. Parse; `people.length` must equal the file's people (400); no rows → 400.
2. `hashesOf(csv, file)` = [sha256 of the parsed people + rows (no "Total balance" rows, which carry the export date, so a re-downloaded export still matches), legacy sha256 of the whole text (CRLF → LF, trimmed) that older imports were stored under]. Either one imported into a non-deleted group I'm still in → 409 `ALREADY_IMPORTED`; new imports store the first.
3. Group currency = the most common row currency.
4. `withTx`: `resolve` people → exactly one `me` (400); `user` must be my friend (422); `email` → `findOrInvite` + befriend; duplicates → 400. Insert group (type `other`) and members. For each row `swShares(row, ids)` → `writeExpense` directly (split stored as `exact`, payments as `payment` with the CSV description in `details`). Upsert `imports(user_id, file_hash, group_id)`. Log one `group_created`.
5. After commit: `sendInvites` for new placeholders. Return `{groupId, expenses, payments, skipped}` (201).

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| POST | `/api/import/splitwise/preview` | yes | `{csv ≤ 2,000,000 chars}` → `ImportPreview` | 400 not a Splitwise file, 429 |
| POST | `/api/import/splitwise` | yes | `ImportSplitwiseInput {csv, groupName, people[2..50]}` → 201 `ImportResult` | 400, 409 `ALREADY_IMPORTED`, 422, 429 |

## Rules and invariants
- Balances must match Splitwise exactly: shares come from the per-person nets (`swShares`); the DB trigger still enforces Σpaid = Σowed = amount.
- One import per (user, file hash) while the target group exists.
- Expense rows are re-checked with `computeShares` (exact split from the nets), so a bad row is a 400 `SplitError`; payments use core `paymentShares`. `checkEligibility` is skipped (everyone is made a member first).
- Only one activity row and one ping per import: `group_created` with `payload.imported = {expenses, payments}`.

## Tests
`Import/handlers.test.ts`: preview suggestions and totals, full import with invites and exact balances, duplicate 409, mapping errors, bad file 400, 401. Parser tests in `packages/core/src/splitwiseCsv.test.ts`. No e2e with a real upload (T-03).

## Gotchas
- The tx takes `pg_advisory_xact_lock(hashtext('import:<me>:<hash>'))` and re-checks `existingImport`, so a double submit makes one group (the other gets 409). The `imports` insert stays an upsert so a file can be re-imported after its group is deleted.
- Long files run in one transaction (`ponytail:` note, `maxDuration = 60`).

## Known issues
None.
