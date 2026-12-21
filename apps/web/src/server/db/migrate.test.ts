import { beforeEach, describe, expect, test } from "bun:test";
import pg from "pg";
import { resetDb } from "../test/fixtures";
import { type Db, pool, withTx } from "./client";
import { migrate } from "./migrate";

const insertUser = async (email: string) =>
  (
    await pool().query<{ id: string }>(
      "INSERT INTO users (email, name) VALUES ($1, 'U') RETURNING id",
      [email],
    )
  ).rows[0]!.id;

const insertExpense = (c: Db, by: string, amount: string) =>
  c.query<{ id: string }>(
    `INSERT INTO expenses (description, amount_minor, currency_code, date, split_type, split_input, created_by, updated_by)
     VALUES ('t', $2, 'USD', '2026-12-11', 'equal', '{}', $1, $1) RETURNING id`,
    [by, amount],
  );

beforeEach(resetDb);

test("migrate is idempotent and records applied files", async () => {
  await migrate(pool());
  const { rows } = await pool().query(
    "SELECT name FROM schema_migrations ORDER BY name",
  );
  expect(rows.map((r) => r.name)).toEqual(["0001_init.sql", "0002_password_resets.sql", "0003_rate_limits.sql", "0004_deleted_users.sql", "0005_email_first_auth.sql", "0006_imports.sql", "0007_simplify_off_by_default.sql", "0008_group_invites.sql", "0009_deleted_users_check.sql", "0010_group_cover.sql"]);
});

test("two concurrent migrators (e.g. overlapping deploys) don't collide: advisory lock", async () => {
  const S = "mig_race";
  await pool().query(`DROP SCHEMA IF EXISTS ${S} CASCADE; CREATE SCHEMA ${S}`);
  const mk = () => new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, options: `-c search_path=${S}` });
  const [a, b] = [mk(), mk()];
  try {
    const [ra, rb] = await Promise.all([migrate(a), migrate(b)]);
    expect([...ra, ...rb].sort()).toEqual(["0001_init.sql", "0002_password_resets.sql", "0003_rate_limits.sql", "0004_deleted_users.sql", "0005_email_first_auth.sql", "0006_imports.sql", "0007_simplify_off_by_default.sql", "0008_group_invites.sql", "0009_deleted_users_check.sql", "0010_group_cover.sql"]);
    expect((await a.query("SELECT count(*)::int AS n FROM schema_migrations")).rows[0].n).toBe(10);
  } finally {
    await a.end();
    await b.end();
    await pool().query(`DROP SCHEMA ${S} CASCADE`);
  }
});

test("pg returns bigint columns as strings (no int8 type parser)", async () => {
  const { rows } = await pool().query("SELECT 100000000000::bigint AS v");
  expect(rows[0].v).toBe("100000000000");
});

describe("expense balance trigger (checked at COMMIT)", () => {
  test("balanced expense + shares commits", async () => {
    const a = await insertUser("a@x.io");
    const b = await insertUser("b@x.io");
    await withTx(async (c) => {
      const id = (await insertExpense(c, a, "1000")).rows[0]!.id;
      await c.query(
        "INSERT INTO expense_shares (expense_id, user_id, paid_minor, owed_minor) VALUES ($1,$2,1000,500),($1,$3,0,500)",
        [id, a, b],
      );
    });
    expect(
      (await pool().query("SELECT count(*) FROM expense_shares")).rows[0].count,
    ).toBe("2");
  });

  test("owed sum mismatch is rejected", async () => {
    const a = await insertUser("a@x.io");
    const b = await insertUser("b@x.io");
    const run = withTx(async (c) => {
      const id = (await insertExpense(c, a, "1000")).rows[0]!.id;
      await c.query(
        "INSERT INTO expense_shares (expense_id, user_id, paid_minor, owed_minor) VALUES ($1,$2,1000,500),($1,$3,0,499)",
        [id, a, b],
      );
    });
    await expect(run).rejects.toThrow(/do not sum to amount/);
    expect(
      (await pool().query("SELECT count(*) FROM expenses")).rows[0].count,
    ).toBe("0");
  });

  test("expense with no shares is rejected", async () => {
    const a = await insertUser("a@x.io");
    await expect(withTx((c) => insertExpense(c, a, "1000"))).rejects.toThrow(
      /do not sum/,
    );
  });

  test("changing amount without shares is rejected", async () => {
    const a = await insertUser("a@x.io");
    const id = await withTx(async (c) => {
      const id = (await insertExpense(c, a, "1000")).rows[0]!.id;
      await c.query("INSERT INTO expense_shares VALUES ($1,$2,1000,1000)", [
        id,
        a,
      ]);
      return id;
    });
    await expect(
      pool().query("UPDATE expenses SET amount_minor = 999 WHERE id = $1", [
        id,
      ]),
    ).rejects.toThrow(/do not sum/);
  });
});

describe("row constraints", () => {
  test("email must be lowercase; unique", async () => {
    await expect(insertUser("A@x.io")).rejects.toThrow(/check constraint/);
    await insertUser("a@x.io");
    await expect(insertUser("a@x.io")).rejects.toThrow(/users_email_key/);
  });
  test("passwordless: no password column, no reset table; one live code per email", async () => {
    const cols = await pool().query("SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'password_hash'");
    expect(cols.rowCount).toBe(0);
    expect((await pool().query("SELECT to_regclass('password_resets') AS t")).rows[0].t).toBeNull();
    await pool().query("INSERT INTO email_codes (email, code_hash, expires_at) VALUES ('a@x.io', '\\x01', now())");
    await expect(pool().query("INSERT INTO email_codes (email, code_hash, expires_at) VALUES ('a@x.io', '\\x02', now())")).rejects.toThrow();
  });
  test("status 'deleted' if and only if the email is the anonymized deleted+<id>@invalid (B-35)", async () => {
    const u = await insertUser("a@x.io");
    await expect(pool().query("UPDATE users SET status = 'deleted' WHERE id = $1", [u])).rejects.toThrow(/users_deleted_email/);
    await expect(pool().query("UPDATE users SET email = 'deleted+' || id || '@invalid' WHERE id = $1", [u])).rejects.toThrow(/users_deleted_email/);
    await pool().query("UPDATE users SET status = 'deleted', email = 'deleted+' || id || '@invalid' WHERE id = $1", [u]);
  });
  test("friendships are stored ordered", async () => {
    const [x, y] = [
      await insertUser("a@x.io"),
      await insertUser("b@x.io"),
    ].sort();
    await expect(
      pool().query(
        "INSERT INTO friendships (user_low, user_high) VALUES ($1,$2)",
        [y, x],
      ),
    ).rejects.toThrow();
  });
  test("amount must be > 0 and <= 1e11; is_payment matches split_type", async () => {
    const a = await insertUser("a@x.io");
    await expect(withTx((c) => insertExpense(c, a, "0"))).rejects.toThrow(
      /check constraint/,
    );
    await expect(
      withTx((c) => insertExpense(c, a, "100000000001")),
    ).rejects.toThrow(/check constraint/);
    await expect(
      pool().query(
        `INSERT INTO expenses (description, amount_minor, currency_code, date, split_type, split_input, created_by, updated_by, is_payment)
         VALUES ('t', 1, 'USD', '2026-12-11', 'equal', '{}', $1, $1, true)`,
        [a],
      ),
    ).rejects.toThrow(/check constraint/);
  });
});
