import type { Login, Signup } from "@repo/validator";
import { pool } from "../../db/client";
import { sessionToken } from "../../http/auth";
import { clearSessionCookie, sessionCookie } from "../../http/cookies";
import { HttpError } from "../../http/errors";
import { json, noContent } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import { bump, clearKeys, rateLimit, release } from "../../security/rateLimit";
import * as auth from "./authService";

export const LOGIN_LIMIT = { name: "login", limit: 10, windowMs: 60_000 };
export const SIGNUP_LIMIT = { name: "signup", limit: 10, windowMs: 3_600_000 };

// Two failure counters (rows in rate_limits, shared by every instance). Each attempt is reserved
// atomically BEFORE the password is checked (so parallel requests can't overshoot) and given back on success:
// - 5 per (email, client) per 15 min: an attacker spamming a victim's email locks only themselves.
// - 50 per email per hour from any clients (login only): caps distributed guessing (N IPs can't get
//   5×N tries). Trade-off: anyone can lock an email's logins for an hour; a password reset clears it.
const PAIR = { limit: 5, windowMs: 15 * 60_000 };
const EMAIL = { limit: 50, windowMs: 60 * 60_000 };
const pairKey = (email: string, client: string) => [`login-fail:${email}|${client}`, PAIR] as const;
const keys = (email: string, client: string) => [pairKey(email, client), [`login-fail:${email}`, EMAIL] as const];
type Keys = ReturnType<typeof keys>;

/** After a password reset: drop the email's lockouts (per-email and every (email, client) pair). */
export const clearLoginFailures = (email: string) => clearKeys(`login-fail:${email}`);

/** Counts one attempt on every key, or none: 429 when any is used up. */
async function reserve(ks: Keys | [Keys[0]]) {
  const taken: string[] = [];
  for (const [key, opts] of ks) {
    const r = await rateLimit(key, opts);
    if (!r.ok) {
      for (const k of taken) await release(k);
      throw new HttpError(429, "RATE_LIMITED", "Too many failed logins", undefined, {
        "Retry-After": String(r.retryAfterSec),
      });
    }
    taken.push(key);
  }
  return taken;
}

/**
 * Runs `attempt` under the failure counters: reserved up front, kept on INVALID_CREDENTIALS,
 * given back otherwise. `emailCap: false` (re-auth of a signed-in user) skips the email-wide key.
 */
export async function guardAttempt<T>(email: string, client: string, emailCap: boolean, attempt: () => Promise<T>) {
  const taken = await reserve(emailCap ? keys(email, client) : [pairKey(email, client)]);
  const giveBack = async () => {
    for (const k of taken) await release(k);
  };
  try {
    const out = await attempt();
    await giveBack(); // only failures count
    return out;
  } catch (e) {
    if (!(e instanceof HttpError && e.code === "INVALID_CREDENTIALS")) await giveBack();
    throw e;
  }
}

/** Test helper / seed: counts a failure on both keys without an attempt. */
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
  const s = await guardAttempt(body.email, clientKey(req), true, () => auth.login(pool(), body));
  return respond(s, body.client, 200);
}

export async function logout({ req }: Ctx<true, undefined, undefined>) {
  await auth.logout(pool(), sessionToken(req)!);
  return noContent({ "set-cookie": clearSessionCookie() });
}
