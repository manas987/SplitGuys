import type { AuthStart, VerifyCode } from "@repo/validator";
import { after } from "next/server";
import { pool } from "../../db/client";
import { HttpError } from "../../http/errors";
import { json } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import { sendMail } from "../../mail/mail";
import { rateLimit, release } from "../../security/rateLimit";
import { respond } from "../Auth/handlers";
import * as svc from "./emailAuthService";

// Per client (route-level). Each code also dies after 5 wrong guesses (service).
export const START_LIMIT = { name: "auth-start", limit: 30, windowMs: 3_600_000 };
export const VERIFY_LIMIT = { name: "auth-verify", limit: 30, windowMs: 600_000 };
// Mailing a code: per (email, client) so one attacker can't burn a victim's quota; the email cap bounds mail volume.
const PER_EMAIL_CLIENT = { limit: 5, windowMs: 3_600_000 };
const PER_EMAIL = { limit: 15, windowMs: 3_600_000 };
// Wrong guesses per email per day, across codes: bounds brute force to ~3.6k of 1M codes a year.
// Trade-off: anyone can lock an email out for a day by guessing wrong 10 times (spec §9).
const FAILS = { limit: 10, windowMs: 24 * 3_600_000 };

/** after() keeps a serverless function alive until the task ends (Vercel kills bare promises). Test seam. */
export const bg: { after: (task: () => Promise<unknown>) => void } = { after };

const limited = (retryAfterSec: number) =>
  new HttpError(429, "RATE_LIMITED", "Too many attempts", undefined, { "Retry-After": String(retryAfterSec) });

/** Mails a code after the response. `newUser` tells the app to ask for a name (enumerable by design). */
export async function start({ req, body }: Ctx<false, typeof AuthStart, undefined>) {
  for (const [key, opts] of [
    [`auth-code-email:${body.email}|${clientKey(req)}`, PER_EMAIL_CLIENT],
    [`auth-code-email:${body.email}`, PER_EMAIL],
  ] as const) {
    const r = await rateLimit(key, opts);
    if (!r.ok) throw limited(r.retryAfterSec);
  }
  const mail = svc.codeEmail(body.email, await svc.issueCode(pool(), body.email));
  bg.after(() => sendMail(mail).catch((e) => console.error("[mail] sign-in code send failed:", (e as Error).message)));
  return json({ newUser: !(await svc.isActive(pool(), body.email)) });
}

/** Runs a code check under the daily wrong-guess cap: reserved up front, given back unless INVALID_CODE. */
export async function guardCode<T>(email: string, attempt: () => Promise<T>): Promise<T> {
  const key = `code-fail:${email}`;
  const r = await rateLimit(key, FAILS);
  if (!r.ok) throw limited(r.retryAfterSec);
  try {
    const out = await attempt();
    await release(key);
    return out;
  } catch (e) {
    if (!(e instanceof HttpError && e.code === "INVALID_CODE")) await release(key);
    throw e;
  }
}

export async function verify({ body }: Ctx<false, typeof VerifyCode, undefined>) {
  const s = await guardCode(body.email, () => svc.verify(pool(), body));
  return respond(s, body.client, s.created ? 201 : 200);
}
