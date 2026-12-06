import type { Login, Signup } from "@repo/validator";
import { pool } from "../../db/client";
import { sessionToken } from "../../http/auth";
import { clearSessionCookie, sessionCookie } from "../../http/cookies";
import { HttpError } from "../../http/errors";
import { json, noContent } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import { bump, clearKeys, peek } from "../../security/rateLimit";
import * as auth from "./authService";

export const LOGIN_LIMIT = { name: "login", limit: 10, windowMs: 60_000 };
export const SIGNUP_LIMIT = { name: "signup", limit: 10, windowMs: 3_600_000 };

// Two failure counters (rows in rate_limits, shared by every instance); a locked one is refused
// before the password is checked:
// - 5 per (email, client) per 15 min: an attacker spamming a victim's email locks only themselves.
// - 50 per email per hour from any clients: caps distributed guessing (N IPs can't get 5×N tries).
const PAIR = { limit: 5, windowMs: 15 * 60_000 };
const EMAIL = { limit: 50, windowMs: 60 * 60_000 };
const keys = (email: string, client: string) =>
  [[`login-fail:${email}|${client}`, PAIR], [`login-fail:${email}`, EMAIL]] as const;

/** After a password reset: drop the email's lockouts (per-email and every (email, client) pair). */
export const clearLoginFailures = (email: string) => clearKeys(`login-fail:${email}`);

export async function checkLocked(email: string, client: string) {
  for (const [key, { limit }] of keys(email, client)) {
    const f = await peek(key);
    if (f && f.count >= limit)
      throw new HttpError(429, "RATE_LIMITED", "Too many failed logins", undefined, {
        "Retry-After": String(f.retryAfterSec),
      });
  }
}
export async function recordFailure(email: string, client: string) {
  for (const [key, { windowMs }] of keys(email, client)) await bump(key, windowMs);
}

function respond(s: { user: unknown; token: string }, client: "web" | "mobile", status: number) {
  return client === "mobile"
    ? json(s, { status })
    : json({ user: s.user }, { status, headers: { "set-cookie": sessionCookie(s.token) } });
}

export async function signup({ body }: Ctx<false, typeof Signup, undefined>) {
  return respond(await auth.signup(pool(), body), body.client, 201);
}

export async function login({ req, body }: Ctx<false, typeof Login, undefined>) {
  const client = clientKey(req);
  await checkLocked(body.email, client);
  try {
    return respond(await auth.login(pool(), body), body.client, 200);
  } catch (e) {
    if (e instanceof HttpError && e.code === "INVALID_CREDENTIALS") await recordFailure(body.email, client);
    throw e;
  }
}

export async function logout({ req }: Ctx<true, undefined, undefined>) {
  await auth.logout(pool(), sessionToken(req)!);
  return noContent({ "set-cookie": clearSessionCookie() });
}
