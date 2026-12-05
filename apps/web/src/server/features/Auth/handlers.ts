import type { Login, Signup } from "@repo/validator";
import { pool } from "../../db/client";
import { sessionToken } from "../../http/auth";
import { clearSessionCookie, sessionCookie } from "../../http/cookies";
import { HttpError } from "../../http/errors";
import { json, noContent } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import * as auth from "./authService";

export const LOGIN_LIMIT = { name: "login", limit: 10, windowMs: 60_000 };
export const SIGNUP_LIMIT = { name: "signup", limit: 10, windowMs: 3_600_000 };

// Two failure counters; a locked one is refused before the password is checked:
// - 5 per (email, client) per 15 min: an attacker spamming a victim's email locks only themselves.
// - 50 per email per hour from any clients: caps distributed guessing (N IPs can't get 5×N tries).
// ponytail: per-process memory like rateLimit; move with it to Postgres/Redis for >1 instance.
const PAIR = { limit: 5, windowMs: 15 * 60_000 };
const EMAIL = { limit: 50, windowMs: 60 * 60_000 };
const failures = new Map<string, { count: number; resetAt: number }>();
let nextSweep = 0;
export const resetLoginFailures = () => (failures.clear(), (nextSweep = 0));
export const loginFailureCount = () => failures.size;
const keys = (email: string, client: string) =>
  [[`${email}|${client}`, PAIR], [email, EMAIL]] as const;

function checkLocked(email: string, client: string) {
  for (const [key, { limit }] of keys(email, client)) {
    const f = failures.get(key);
    if (!f || Date.now() >= f.resetAt) failures.delete(key);
    else if (f.count >= limit)
      throw new HttpError(429, "RATE_LIMITED", "Too many failed logins", undefined, {
        "Retry-After": String(Math.ceil((f.resetAt - Date.now()) / 1000)),
      });
  }
}
export function recordFailure(email: string, client: string) {
  const now = Date.now();
  // Sweep expired entries so attacker-chosen emails can't grow the map forever (as rateLimit does).
  // At most once a minute, so a full map of live entries doesn't make every failure O(n).
  if (failures.size > 10_000 && now >= nextSweep) {
    nextSweep = now + 60_000;
    for (const [k, v] of failures) if (now >= v.resetAt) failures.delete(k);
  }
  for (const [key, { windowMs }] of keys(email, client)) {
    const prev = failures.get(key);
    const f = prev && now < prev.resetAt ? prev : { count: 0, resetAt: now + windowMs };
    f.count++;
    failures.set(key, f);
  }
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
  checkLocked(body.email, client);
  try {
    return respond(await auth.login(pool(), body), body.client, 200);
  } catch (e) {
    if (e instanceof HttpError && e.code === "INVALID_CREDENTIALS") recordFailure(body.email, client);
    throw e;
  }
}

export async function logout({ req }: Ctx<true, undefined, undefined>) {
  await auth.logout(pool(), sessionToken(req)!);
  return noContent({ "set-cookie": clearSessionCookie() });
}
