import { beforeEach, expect, test } from "bun:test";
import { GET as listRoute, POST as createRoute } from "@/app/api/expenses/[id]/comments/route";
import { DELETE as delRoute } from "@/app/api/comments/[id]/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { authed, makeExpense, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { createComment, deleteComment, listComments } from "./commentsService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);

test("create/list oldest first with author; system comments have user null; deleted excluded", async () => {
  const [a, b] = [await makeUser({ name: "A" }), await makeUser()];
  const g = await makeGroup(a, [b]);
  const e = await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const c1 = await createComment(pool(), a.id, e.id, "first");
  expect(c1).toMatchObject({ expenseId: e.id, kind: "user", content: "first", user: { id: a.id, name: "A" } });
  expect(typeof c1.createdAt).toBe("string");
  await pool().query("INSERT INTO comments (expense_id, kind, content) VALUES ($1, 'system', 'sys')", [e.id]);
  const c3 = await createComment(pool(), b.id, e.id, "third");
  const list = await listComments(pool(), a.id, e.id);
  expect(list.map((c) => c.content)).toEqual(["first", "sys", "third"]);
  expect(list[1]!.user).toBeNull();
  await deleteComment(pool(), b.id, c3.id);
  expect((await listComments(pool(), a.id, e.id)).map((c) => c.content)).toEqual(["first", "sys"]);
  const { rows } = await pool().query("SELECT visible_to FROM activities WHERE type = 'comment_created'");
  expect(rows).toHaveLength(2);
  expect(rows[0].visible_to.sort()).toEqual([a.id, b.id].sort());
});

test("stranger can't list/create (404); only the author can delete (others → 404)", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const e = await makeExpense({ by: a, participants: [a, b] });
  const s = await makeUser();
  expect(await fail(listComments(pool(), s.id, e.id))).toBe("NOT_FOUND");
  expect(await fail(createComment(pool(), s.id, e.id, "x"))).toBe("NOT_FOUND");
  const c = await createComment(pool(), a.id, e.id, "mine");
  expect(await fail(deleteComment(pool(), b.id, c.id))).toBe("NOT_FOUND");
});

test("routes: list 200, create 201, delete 204", async () => {
  const a = await makeUser();
  const e = await makeExpense({ by: a, participants: [a] });
  const as = await authed(a);
  const params = { id: e.id };
  const r = await call(createRoute, { body: { content: "  hi  " }, params, as });
  expect(r.status).toBe(201);
  const c = (await r.json()) as { id: string; content: string };
  expect(c.content).toBe("hi");
  expect((await call(listRoute, { params, as })).status).toBe(200);
  expect((await call(delRoute, { method: "DELETE", params: { id: c.id }, as })).status).toBe(204);
});

test("audit: deleting a comment removes its text from everyone's activity feed", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  const e = await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const c = await createComment(pool(), a.id, e.id, "my secret pin is 1234");
  await deleteComment(pool(), a.id, c.id);
  const { rows } = await pool().query("SELECT payload FROM activities WHERE type = 'comment_created' AND expense_id = $1", [e.id]);
  expect(JSON.stringify(rows)).not.toContain("1234");
});
