import { isApiError } from "@repo/api-client";
import { ForgotPassword } from "@repo/validator";
import { retryText } from "@/features/dates";
import { errorMessage } from "@/features/format";

// Shown for every submitted email: the API always returns 204 so it can't be used to probe accounts.
export const FORGOT_SENT = "If an account exists for that email, we've sent a reset link. It expires in 1 hour. Open it on this phone or any device.";

export const forgotEmail = (raw: string): string | null => {
  const r = ForgotPassword.safeParse({ email: raw.trim() });
  return r.success ? r.data.email : null;
};

export function forgotError(e: unknown): string | null {
  if (isApiError(e, "RATE_LIMITED")) return `${e.message}. ${retryText(e.retryAfterSec)}.`;
  return errorMessage(e);
}
