import type { Comment } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { notFound } from "../../http/errors";
import { logExpenseActivity, requireVisible, requireWritable } from "../Expenses/expenseWrite";
import { iso } from "../Expenses/expenseView";
import { alreadyCreated } from "../shared/idempotent";

const SELECT = `SELECT c.id, c.expense_id AS "expenseId", c.kind, c.content, ${iso("c.created_at")} AS "createdAt",
  CASE WHEN u.id IS NULL THEN NULL ELSE json_build_object('id', u.id, 'name', u.name, 'email', u.email, 'status', u.status) END AS user
  FROM comments c LEFT JOIN users u ON u.id = c.user_id`;

/** Oldest first, deleted excluded. 404 unless the expense is visible to me. */
export async function listComments(db: Db, me: string, expenseId: string): Promise<Comment[]> {
  await requireVisible(db, expenseId, me);
  const { rows } = await db.query<Comment>(
    `${SELECT} WHERE c.expense_id = $1 AND c.deleted_at IS NULL ORDER BY c.created_at, c.id`,
    [expenseId],
  );
  return rows;
}

export async function createComment(db: Db, me: string, expenseId: string, content: string, clientId?: string): Promise<Comment> {
  await requireWritable(db, expenseId, me);
  const id = (await alreadyCreated(db, "comments", clientId, me)) ? clientId! : await withTx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO comments (id, expense_id, user_id, kind, content)
       VALUES (COALESCE($4::uuid, gen_random_uuid()), $1, $2, 'user', $3) RETURNING id`,
      [expenseId, me, content, clientId ?? null],
    );
    await logExpenseActivity(c, me, "comment_created", expenseId, [], { content });
    return rows[0]!.id;
  });
  const { rows } = await db.query<Comment>(`${SELECT} WHERE c.id = $1`, [id]);
  return rows[0]!;
}

/** Only the author may delete; anyone else gets 404. */
export async function deleteComment(db: Db, me: string, commentId: string): Promise<void> {
  const { rowCount } = await db.query(
    "UPDATE comments SET deleted_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL",
    [commentId, me],
  );
  if (!rowCount) throw notFound();
}
