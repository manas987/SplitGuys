import type { ForgotPassword, ResetPassword } from "@repo/validator";
import { after } from "next/server";
import { env } from "../../env";
import { HttpError } from "../../http/errors";
import { type Ctx, clientKey } from "../../http/route";
import { sendMail } from "../../mail/mail";
import { rateLimit } from "../../security/rateLimit";
import { clearLoginFailures } from "../Auth/handlers";
import * as svc from "./passwordResetService";

export const FORGOT_LIMIT = { name: "forgot-password", limit: 5, windowMs: 3_600_000 };
export const RESET_LIMIT = { name: "reset-password", limit: 10, windowMs: 3_600_000 };
// Per (email, client) so one attacker can't burn a victim's quota; the looser email-wide cap bounds mail volume.
const PER_EMAIL_CLIENT = { limit: 3, windowMs: 3_600_000 };
const PER_EMAIL = { limit: 10, windowMs: 3_600_000 };

/** after() keeps a serverless function alive until the task ends (Vercel kills bare promises). Test seam. */
export const bg: { after: (task: () => Promise<unknown>) => void } = { after };

/**
 * Always 204 (no enumeration). The mail is sent in after(), once the response is out, so Resend
 * latency doesn't reveal which emails exist.
 */
// ponytail: known emails still cost one extra INSERT/DELETE (~ms) before the 204; move the whole
// lookup off the request path (queue) if that difference ever matters. Rate limits cap sampling.
export async function forgotPassword({ req, body }: Ctx<false, typeof ForgotPassword, undefined>) {
  for (const [key, opts] of [
    [`forgot-password-email:${body.email}|${clientKey(req)}`, PER_EMAIL_CLIENT],
    [`forgot-password-email:${body.email}`, PER_EMAIL],
  ] as const) {
    const r = await rateLimit(key, opts);
    if (!r.ok)
      throw new HttpError(429, "RATE_LIMITED", "Too many requests", undefined, {
        "Retry-After": String(r.retryAfterSec),
      });
  }
  const t = await svc.createResetToken(body.email);
  if (t) {
    const link = `${env().APP_ORIGIN}/reset-password?token=${encodeURIComponent(t.token)}`;
    const mail = svc.resetEmail(t.email, link);
    bg.after(() =>
      sendMail(mail).catch((e) => console.error("[mail] password reset send failed:", (e as Error).message)),
    );
  }
}

export async function resetPassword({ body }: Ctx<false, typeof ResetPassword, undefined>) {
  await clearLoginFailures(await svc.resetPassword(body.token, body.password));
}
