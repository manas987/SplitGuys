import { isApiError } from "@repo/api-client";
import { retryText } from "@/features/dates";
import { errorMessage } from "@/features/format";

export const DELETED_NOTICE = "Your account was deleted. Thanks for using SplitGuys.";

// Where each delete-account failure is shown. A wrong code keeps the user signed in on this screen.
export function deleteAccountError(e: unknown): { code?: string; unsettled?: string; form?: string } {
  if (!e) return {};
  if (isApiError(e, "INVALID_CODE")) return { code: "That code is wrong or has expired. Send a new one." };
  if (isApiError(e, "VALIDATION_ERROR")) return { code: "Enter the 6-digit code." };
  if (isApiError(e, "BALANCES_NOT_SETTLED")) return { unsettled: "Settle up with everyone before deleting your account." };
  if (isApiError(e, "RATE_LIMITED")) return { form: `Too many attempts. ${retryText(e.retryAfterSec)}.` };
  return { form: errorMessage(e)! };
}
