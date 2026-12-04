import type { Login, Signup } from "@repo/validator";
import { pool } from "../../db/client";
import { sessionToken } from "../../http/auth";
import { clearSessionCookie, sessionCookie } from "../../http/cookies";
import { HttpError } from "../../http/errors";
import { json, noContent } from "../../http/json";
import type { Ctx } from "../../http/route";
import * as auth from "./authService";

export const LOGIN_LIMIT = { name: "login", limit: 10, windowMs: 60_000 };
export const SIGNUP_LIMIT = { name: "signup", limit: 10, windowMs: 3_600_000 };

// 5 failed logins per email per 15 min; a locked email is refused before the password is checked.
// ponytail: per-process memory like rateLimit; move with it to Postgres/Redis for >1 instance.
const FAIL_LIMIT = 5;
const FAIL_WINDOW_MS = 15 * 60_000;
const failures = new Map<string, { count: number; resetAt: number }>();
export const resetLoginFailures = () => failures.clear();
export const loginFailureCount = () => failures.size;

function checkLocked(email: string) {
  const f = failures.get(email);
  if (!f || Date.now() >= f.resetAt) return failures.delete(email);
  if (f.count >= FAIL_LIMIT)
    throw new HttpError(429, "RATE_LIMITED", "Too many failed logins", undefined, {
      "Retry-After": String(Math.ceil((f.resetAt - Date.now()) / 1000)),
    });
}
export function recordFailure(email: string) {
  const now = Date.now();
  // Sweep expired entries so attacker-chosen emails can't grow the map forever (as rateLimit does).
  if (failures.size > 10_000) for (const [k, v] of failures) if (now >= v.resetAt) failures.delete(k);
  const prev = failures.get(email);
  const f = prev && now < prev.resetAt ? prev : { count: 0, resetAt: now + FAIL_WINDOW_MS };
  f.count++;
  failures.set(email, f);
}

function respond(s: { user: unknown; token: string }, client: "web" | "mobile", status: number) {
  return client === "mobile"
    ? json(s, { status })
    : json({ user: s.user }, { status, headers: { "set-cookie": sessionCookie(s.token) } });
}

export async function signup({ body }: Ctx<false, typeof Signup, undefined>) {
  return respond(await auth.signup(pool(), body), body.client, 201);
}

export async function login({ body }: Ctx<false, typeof Login, undefined>) {
  checkLocked(body.email);
  try {
    return respond(await auth.login(pool(), body), body.client, 200);
  } catch (e) {
    if (e instanceof HttpError && e.code === "INVALID_CREDENTIALS") recordFailure(body.email);
    throw e;
  }
}

export async function logout({ req }: Ctx<true, undefined, undefined>) {
  await auth.logout(pool(), sessionToken(req)!);
  return noContent({ "set-cookie": clearSessionCookie() });
}
