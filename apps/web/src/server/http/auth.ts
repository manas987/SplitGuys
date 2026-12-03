import type { User } from "@repo/validator/responses";
import { pool } from "../db/client";
import { hashToken } from "../security/session";
import { SESSION_COOKIE, readCookie } from "./cookies";

/** Bearer (mobile) wins over the sw_session cookie (web) when both are present. */
export function sessionToken(req: Request): string | null {
  const bearer = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "");
  return bearer
    ? bearer[1]!
    : readCookie(req.headers.get("cookie"), SESSION_COOKIE);
}

export async function resolveUser(req: Request): Promise<User | null> {
  const token = sessionToken(req);
  if (!token) return null;
  const { rows } = await pool().query<User>(
    `SELECT u.id, u.email, u.name, u.status, u.default_currency AS "defaultCurrency"
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = decode($1, 'hex') AND s.expires_at > now() AND u.status = 'active'`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}
