import { randomInt } from "node:crypto";
import type { User } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { HttpError } from "../../http/errors";
import { hashToken } from "../../security/session";
import { createSession } from "../Auth/authService";
import { USER_COLS } from "../shared/users";

const MAX_ATTEMPTS = 5;
export const invalidCode = () => new HttpError(400, "INVALID_CODE", "That code is wrong or has expired");
const codeHash = (email: string, code: string) => hashToken(`${email}:${code}`);

/** Active account for this email? (New and invited emails need a name at verify.) */
export async function isActive(db: Db, email: string): Promise<boolean> {
  const { rows } = await db.query("SELECT 1 FROM users WHERE email = $1 AND status = 'active'", [email]);
  return rows.length > 0;
}

/** Fresh 6-digit code for the email, replacing any earlier one (10 minutes, 5 guesses). */
export async function issueCode(db: Db, email: string): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.query(
    `INSERT INTO email_codes (email, code_hash, expires_at) VALUES ($1, decode($2, 'hex'), now() + interval '10 minutes')
     ON CONFLICT (email) DO UPDATE SET code_hash = EXCLUDED.code_hash, attempts = 0, expires_at = EXCLUDED.expires_at`,
    [email, codeHash(email, code)],
  );
  return code;
}

/** Right code → ok (deleted when `consume`). Wrong → one guess counted (the code dies at 5) → INVALID_CODE. */
export async function checkCode(db: Db, email: string, code: string, consume = true): Promise<void> {
  const { rows } = await db.query<{ ok: boolean }>(
    `UPDATE email_codes SET attempts = attempts + CASE WHEN code_hash = decode($2, 'hex') THEN 0 ELSE 1 END
     WHERE email = $1 AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}
     RETURNING code_hash = decode($2, 'hex') AS ok`,
    [email, codeHash(email, code)],
  );
  if (!rows[0]?.ok) throw invalidCode();
  if (consume) await db.query("DELETE FROM email_codes WHERE email = $1", [email]);
}

/**
 * Code → session. An active user signs in; a new email (or an invited placeholder, keeping its id so
 * balances carry over) becomes an account named `name`. No name for those → NAME_REQUIRED, code kept.
 */
export async function verify(db: Db, i: { email: string; code: string; name?: string }) {
  const active = await isActive(db, i.email);
  if (!active && !i.name) {
    await checkCode(db, i.email, i.code, false); // a wrong code still says INVALID_CODE (and counts)
    throw new HttpError(400, "NAME_REQUIRED", "Tell us your name to create your account");
  }
  await checkCode(db, i.email, i.code);
  const { rows } = await db.query<User>(
    `INSERT INTO users (email, name) VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET
       name = CASE WHEN users.status = 'invited' THEN EXCLUDED.name ELSE users.name END,
       status = 'active', updated_at = now()
     RETURNING ${USER_COLS}, (xmax = 0) AS created`,
    [i.email, i.name ?? "Unnamed"],
  );
  const { created, ...user } = rows[0] as User & { created: boolean };
  return { ...(await createSession(db, user)), created: created || !active };
}

export function codeEmail(to: string, code: string) {
  const text = [
    `Your SplitGuys code is ${code}`,
    "",
    "Enter it to sign in. It expires in 10 minutes.",
    "If you didn't ask for this, ignore this email.",
  ].join("\n");
  const html =
    `<p>Your SplitGuys code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>` +
    `<p>Enter it to sign in. It expires in 10 minutes.</p><p>If you didn't ask for this, ignore this email.</p>`;
  return { to, subject: "Your SplitGuys sign-in code", text, html };
}
