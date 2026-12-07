import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { resolveUser } from "../../http/auth";
import { makeUser, resetDb } from "../../test/fixtures";
import { createSession, logout } from "./authService";

beforeEach(resetDb);

const bearer = (token: string) => new Request("http://x", { headers: { authorization: `Bearer ${token}` } });

test("createSession → a working token; only its hash is stored; expired rows are swept", async () => {
  const u = await makeUser();
  await pool().query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('\\x01', $1, now() - interval '1 day')", [u.id]);
  const { token } = await createSession(pool(), u);
  expect((await resolveUser(bearer(token)))?.id).toBe(u.id);
  const { rows } = await pool().query("SELECT encode(token_hash, 'hex') AS h FROM sessions WHERE user_id = $1", [u.id]);
  expect(rows).toHaveLength(1);
  expect(rows[0].h).not.toContain(token);
});

test("logout deletes the session row", async () => {
  const u = await makeUser();
  const { token } = await createSession(pool(), u);
  await logout(pool(), token);
  expect(await resolveUser(bearer(token))).toBeNull();
});
