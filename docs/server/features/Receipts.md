# Receipts (server)

> One image per expense: upload/replace, delete, and an authorised byte stream. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Receipts/handlers.ts` | `upload` (Content-Length guard, multipart), `remove`, `get` (headers); `UPLOAD_LIMIT` 30/h/user |
| `.../receiptsService.ts` | `uploadReceipt`, `removeReceipt`, `getReceipt`, `MAX_RECEIPT_BYTES`, `tooLarge` |
| `apps/web/src/server/storage.ts` | `saveFile`, `readFile`, `deleteFile`, `blobApi` (test seam) |
| `apps/web/src/server/security/sniffImage.ts` | `sniffImageMime` |
| `apps/web/src/app/api/expenses/[id]/receipt/route.ts` | POST, DELETE |
| `apps/web/src/app/api/receipts/[id]/route.ts` | GET |

## How it works
1. **Upload** `POST /expenses/:id/receipt` (multipart field `file`): missing or > 4 MB + 64 KB `Content-Length` → 413 before buffering; no `file` → 400; file > 4 MB → 413.
2. `uploadReceipt`: `requireWritable`; sniff magic bytes (JPEG/PNG/WebP, else 415); `stripMeta` drops EXIF/XMP/text metadata (GPS, camera) keeping only JPEG orientation (`security/stripMeta.ts`; covers too); `saveFile` writes `<uuid>.<ext>` (Blob `receipts/<key>` private, or disk `RECEIPTS_DIR`); tx deletes the old row and inserts the new one; after commit delete the old file. Any failure deletes the new file. Returns 201 `{id, url: "/api/receipts/<id>"}`.
3. **Delete** `DELETE /expenses/:id/receipt`: `requireWritable`, delete row, delete file; 204 even if none.
4. **Get** `GET /receipts/:id`: row joined to an expense `visibleTo(me)` (404 otherwise); streams bytes with `content-type` = stored mime, `nosniff`, `content-disposition: inline`, `cache-control: private, max-age=3600`.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| POST | `/api/expenses/:id/receipt` | yes | multipart `file` → 201 `Receipt` | 400, 404, 413 `PAYLOAD_TOO_LARGE`, 415 `UNSUPPORTED_MEDIA_TYPE`, 429 |
| DELETE | `/api/expenses/:id/receipt` | yes | → 204 | 404 |
| GET | `/api/receipts/:id` | yes | → image bytes | 404 |

## Rules and invariants
- Type from magic bytes only; client type and filename ignored.
- Storage keys are server-generated and regex-checked before any path use (`storage.ts:11`).
- Blob URLs never leave the server.
- Mobile must send `Authorization: Bearer` when loading the image (`apps/mobile/src/state/api.ts` `receiptHeaders`).

## Tests
`Receipts/receiptsService.test.ts` (sniffing, replace removes old file, get bytes, 415, stranger 404, multipart 201, 413 with/without Content-Length, DELETE 204), `server/storage.test.ts`, `security/authz.upload.test.ts`, `security/sniffImage.test.ts`.

## Gotchas
- Receipt changes log no activity and send no ping.
- Replace: the old file is deleted after commit; a failed cleanup is only logged (orphan file), never the new one.
- Concurrent uploads: the loser hits the `expense_id` UNIQUE → 409.
- Upload/remove need a live (not soft-deleted) expense.

## Known issues
F-12, F-13.
