# Comments (server)

> User and system comments on an expense. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Comments/handlers.ts` | `list`, `create` (201), `remove` |
| `.../commentsService.ts` | `listComments`, `createComment`, `deleteComment` |
| `apps/web/src/app/api/expenses/[id]/comments/route.ts` | GET, POST |
| `apps/web/src/app/api/comments/[id]/route.ts` | DELETE |

## How it works
- **List**: `requireVisible(expenseId)` (404 otherwise), then non-deleted comments oldest first, each with `user` (`PublicUser` or `null` for system comments).
- **Create**: `requireWritable(expenseId)`; `alreadyCreated(db, "comments", clientId, me)` → reuse; else insert `kind='user'` with the client id (or a new uuid) and `logExpenseActivity(..., "comment_created", ..., {content, commentId})` in a tx. Returns the comment (201).
- **Delete**: in a tx, soft delete (`deleted_at = now()`) only where `user_id = me`; anything else (not mine, missing, already deleted) → 404. The matching `comment_created` activity loses its `content` (by `commentId`; older rows by actor + expense + content), so the deleted text doesn't live on in the feed.
- **System comments**: written by `updateExpense` (one per change note, `user_id NULL`); see [Expenses.md](Expenses.md).

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/expenses/:id/comments` | yes | → `Comment[]` | 404 |
| POST | `/api/expenses/:id/comments` | yes | `CreateComment {id?, content 1..1000}` → 201 `Comment` | 400, 404, 409 `ID_TAKEN` |
| DELETE | `/api/comments/:id` | yes | → 204 | 404 |

## Rules and invariants
- Only the author can delete their comment; system comments can't be deleted (no `user_id`).
- Creating needs write access (removed members can read but not comment).
- `commentsCount` on `Expense` counts non-deleted comments (`Expenses/expenseView.ts`).

## Tests
`Comments/commentsService.test.ts`: order, author, system comments, deleted excluded, stranger 404, only author deletes, route status codes. Idempotent create in `shared/sync.test.ts`.

## Gotchas
- Delete logs no activity and sends no ping (`ponytail:` in `shared/activity.ts`); other devices see it on the next refetch.
- Comments need a live expense (404 on a soft-deleted one). Same-id concurrent creates return the one comment.

## Known issues
None.
