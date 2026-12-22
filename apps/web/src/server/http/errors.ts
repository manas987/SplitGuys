import { SplitError } from "@repo/core";
import type { ErrorCode } from "@repo/validator/responses";
import { json } from "./json";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new HttpError(400, "VALIDATION_ERROR", message, details);
export const unauthenticated = (headers?: Record<string, string>) =>
  new HttpError(401, "UNAUTHENTICATED", "Authentication required", undefined, headers);
export const notFound = () => new HttpError(404, "NOT_FOUND", "Not found");
export const conflict = (
  code:
    "BALANCE_NOT_ZERO" | "BALANCES_NOT_SETTLED" | "ALREADY_MEMBER" | "ALREADY_FRIENDS" | "ALREADY_IMPORTED" | "ID_TAKEN" | "STALE_EDIT" | "GROUP_FULL",
  message: string,
) => new HttpError(409, code, message);
export const notEligible = (message: string) =>
  new HttpError(422, "NOT_PARTICIPANT_ELIGIBLE", message);

export const overpayment = (message: string) => new HttpError(422, "OVERPAYMENT", message);

/** Maps any thrown value to the §5 error body. Unknown errors are logged and never leak. */
export function errorResponse(
  e: unknown,
  requestId = crypto.randomUUID(),
): Response {
  if ((e as { code?: unknown })?.code === "23505") { // unique_violation from a race the code didn't catch
    console.warn(`[${requestId}] unique violation`, (e as { constraint?: string }).constraint);
    e = conflict("ID_TAKEN", "This was saved at the same time by another request; try again");
  }
  else if (e instanceof SplitError)
    e = new HttpError(422, "SPLIT_INVALID", e.message, { reason: e.code });
  if (e instanceof HttpError) {
    const error = {
      code: e.code,
      message: e.message,
      ...(e.details === undefined ? {} : { details: e.details }),
    };
    return json({ error }, { status: e.status, headers: e.headers });
  }
  console.error(`[${requestId}]`, e);
  return json(
    {
      error: {
        code: "INTERNAL",
        message: "Internal server error",
        details: { requestId },
      },
    },
    { status: 500 },
  );
}
