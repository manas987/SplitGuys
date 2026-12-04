import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { HttpError } from "../../http/errors";
import { resolveUser } from "../../http/auth";
import { makeUser, resetDb } from "../../test/fixtures";
import { login, logout, signup } from "./authService";

beforeEach(resetDb);

const bearer = (token: string) =>
  new Request("http://x", { headers: { authorization: `Bearer ${token}` } });
const code = (e: unknown) => (e as HttpError).code;

test("signup creates an active user and a working session", async () => {
  const { user, token } = await signup(pool(), {
    name: "Ann",
    email: "ann@example.com",
    password: "longpassword",
  });
  expect(user).toMatchObject({ name: "Ann", email: "ann@example.com", status: "active", defaultCurrency: "USD" });
  expect((await resolveUser(bearer(token)))?.id).toBe(user.id);
  const { rows } = await pool().query("SELECT password_hash FROM users");
  expect(rows[0].password_hash).toStartWith("scrypt$");
});

test("signup with an active email → 409 EMAIL_TAKEN", async () => {
  await makeUser({ email: "a@example.com" });
  const e = await signup(pool(), { name: "A", email: "a@example.com", password: "longpassword" }).catch((x) => x);
  expect(code(e)).toBe("EMAIL_TAKEN");
});

test("signup claims an invited placeholder (same id)", async () => {
  const { rows } = await pool().query(
    "INSERT INTO users (email, name, status) VALUES ('erin@example.com', 'E', 'invited') RETURNING id",
  );
  const { user } = await signup(pool(), { name: "Erin", email: "erin@example.com", password: "longpassword" });
  expect(user.id).toBe(rows[0].id);
  expect(user.status).toBe("active");
  expect(user.name).toBe("Erin");
});

test("login: right password → session; wrong / unknown / invited → INVALID_CREDENTIALS", async () => {
  const u = await makeUser({ email: "b@example.com" });
  const ok = await login(pool(), { email: "b@example.com", password: u.password });
  expect(ok.user.id).toBe(u.id);
  expect((await resolveUser(bearer(ok.token)))?.id).toBe(u.id);
  await pool().query("INSERT INTO users (email, name, status) VALUES ('inv@example.com', 'I', 'invited')");
  for (const [email, password] of [
    ["b@example.com", "wrong-password"],
    ["nobody@example.com", "whatever1"],
    ["inv@example.com", "whatever1"],
  ]) {
    const e = await login(pool(), { email: email!, password: password! }).catch((x) => x);
    expect(e).toBeInstanceOf(HttpError);
    expect((e as HttpError).status).toBe(401);
    expect(code(e)).toBe("INVALID_CREDENTIALS");
  }
});

test("logout deletes the session row", async () => {
  const u = await makeUser();
  const { token } = await login(pool(), { email: u.email, password: u.password });
  await logout(pool(), token);
  expect(await resolveUser(bearer(token))).toBeNull();
});
