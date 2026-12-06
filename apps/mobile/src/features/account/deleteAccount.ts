import { isApiError } from "@repo/api-client";
import { retryText } from "@/features/dates";
import { errorMessage } from "@/features/format";

export const DELETED_NOTICE = "Your account was deleted. Thanks for using SplitGuys.";

// Where each delete-account failure is shown. 401 here is a wrong password: the user stays signed in.
export function deleteAccountError(e: unknown): { password?: string; unsettled?: string; form?: string } {
  if (!e) return {};
  if (isApiError(e, "INVALID_CREDENTIALS")) return { password: "That password isn't right." };
  if (isApiError(e, "VALIDATION_ERROR")) return { password: "Enter your password." };
  if (isApiError(e, "BALANCES_NOT_SETTLED")) return { unsettled: "Settle up with everyone before deleting your account." };
  if (isApiError(e, "RATE_LIMITED")) return { form: `Too many attempts. ${retryText(e.retryAfterSec)}.` };
  return { form: errorMessage(e)! };
}
