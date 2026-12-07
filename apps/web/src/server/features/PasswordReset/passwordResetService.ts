import { withTx } from "../../db/client";
import { HttpError } from "../../http/errors";
import { hashPassword } from "../../security/password";
import { hashToken, newSessionToken } from "../../security/session";

export const invalidResetToken = () =>
  new HttpError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired");

/**
 * New 1-hour token for an active user, replacing any earlier ones (so older links stop working).
 * Unknown and invited (no password) emails → null: the caller sends nothing.
 */
export function createResetToken(email: string): Promise<{ email: string; token: string } | null> {
  return withTx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1 AND status = 'active'",
      [email],
    );
    const id = rows[0]?.id;
    if (!id) return null;
    const { token, hash } = newSessionToken(); // 32 random bytes base64url; only sha256 stored
    await c.query("DELETE FROM password_resets WHERE user_id = $1", [id]);
    await c.query(
      "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, decode($2, 'hex'), now() + interval '1 hour')",
      [id, hash],
    );
    return { email, token };
  });
}

/** One transaction: consume the token, set the password, revoke every session. Returns the user's email. */
export async function resetPassword(token: string, password: string): Promise<string> {
  const hash = await hashPassword(password); // outside the tx: scrypt is slow
  return withTx(async (c) => {
    const { rows } = await c.query<{ user_id: string }>(
      `UPDATE password_resets SET used_at = now()
       WHERE token_hash = decode($1, 'hex') AND used_at IS NULL AND expires_at > now()
         AND EXISTS (SELECT 1 FROM users u WHERE u.id = password_resets.user_id AND u.status = 'active')
       RETURNING user_id`,
      [hashToken(token)],
    );
    const userId = rows[0]?.user_id;
    if (!userId) throw invalidResetToken();
    const u = await c.query<{ email: string }>(
      "UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1 RETURNING email",
      [userId, hash],
    );
    await c.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    return u.rows[0]!.email;
  });
}

export function resetEmail(to: string, link: string) {
  const text = [
    "Someone asked to reset the password for your SplitGuys account.",
    "",
    `Reset it here (the link expires in 1 hour):`,
    link,
    "",
    "If you didn't request this, ignore this email; your password won't change.",
  ].join("\n");
  const html =
    `<p>Someone asked to reset the password for your SplitGuys account.</p>` +
    `<p><a href="${link}">Reset your password</a> (the link expires in 1 hour).</p>` +
    `<p>If you didn't request this, ignore this email; your password won't change.</p>`;
  return { to, subject: "Reset your SplitGuys password", text, html };
}
