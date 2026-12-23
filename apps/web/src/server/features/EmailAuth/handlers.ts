import type { AuthStart, VerifyCode } from "@repo/validator";
import { pool } from "../../db/client";
import { HttpError } from "../../http/errors";
import { json } from "../../http/json";
import { type Ctx, clientKey } from "../../http/route";
import { bg, sendMail } from "../../mail/mail";
import { rateLimit, release } from "../../security/rateLimit";
import { respond } from "../Auth/handlers";
import * as svc from "./emailAuthService";

// Per client (route-level). Each code also dies after 5 wrong guesses (service).
export const START_LIMIT = { name: "auth-start", limit: 30, windowMs: 3_600_000 };
export const VERIFY_LIMIT = { name: "auth-verify", limit: 30, windowMs: 600_000 };
// Mailing a code: per (email, client) so one attacker can't burn a victim's quota; the email cap bounds mail volume.
const PER_EMAIL_CLIENT = { limit: 5, windowMs: 3_600_000 };
const PER_EMAIL = { limit: 15, windowMs: 3_600_000 };
// App-wide, so a botnet can't burn the mail provider's daily quota (shared with invites). Tune with the plan.
const ALL_CODES = { limit: 1000, windowMs: 24 * 3_600_000 };
// Wrong guesses per email per day, across codes: bounds brute force to ~3.6k of 1M codes a year.
// Trade-off: anyone can lock an email out for a day by guessing wrong 10 times (spec §9).
const FAILS = { limit: 10, windowMs: 24 * 3_600_000 };

export { bg }; // tests stub it here

const limited = (retryAfterSec: number) =>
  new HttpError(429, "RATE_LIMITED", "Too many attempts", undefined, { "Retry-After": String(retryAfterSec) });

/** Mails a code after the response. `newUser` tells the app to ask for a name (enumerable by design). */
export async function start({ req, body }: Ctx<false, typeof AuthStart, undefined>) {
  const counted: string[] = [];
  for (const [key, opts] of [
    [`auth-code-email:${body.email}|${clientKey(req)}`, PER_EMAIL_CLIENT],
    [`auth-code-email:${body.email}`, PER_EMAIL],
    ["auth-code-all", ALL_CODES],
  ] as const) {
    const r = await rateLimit(key, opts);
    counted.push(key);
    if (!r.ok) {
      for (const k of counted) await release(k); // a refused request costs no quota
      throw limited(r.retryAfterSec);
    }
  }
  const mail = svc.codeEmail(body.email, await svc.issueCode(pool(), body.email));
  bg.after(() =>
    sendMail(mail).catch(async (e) => {
      console.error("[mail] sign-in code send failed:", (e as Error).message);
      for (const k of counted) await release(k).catch(() => {}); // a mail that never went out costs no quota
    }),
  );
  return json({ newUser: !(await svc.isActive(pool(), body.email)) });
}

/** Runs a code check under the daily wrong-guess cap: reserved up front, given back unless INVALID_CODE. */
export async function guardCode<T>(email: string, attempt: () => Promise<T>): Promise<T> {
  const key = `code-fail:${email}`;
  const r = await rateLimit(key, FAILS);
  if (!r.ok) throw limited(r.retryAfterSec);
  let out: T;
  try {
    out = await attempt();
  } catch (e) {
    const wrongGuess = e instanceof HttpError && e.code === "INVALID_CODE" && !(e as { rightCode?: boolean }).rightCode;
    if (!wrongGuess) await release(key).catch(() => {});
    throw e;
  }
  // Signed in (code spent, session made): a failed quota give-back must not turn that into a 500 (hunt #47).
  await release(key).catch((e) => console.error("[auth] code quota release failed", e));
  return out;
}

export async function verify({ body }: Ctx<false, typeof VerifyCode, undefined>) {
  const s = await guardCode(body.email, () => svc.verify(pool(), body));
  return respond(s, body.client, s.created ? 201 : 200);
}
