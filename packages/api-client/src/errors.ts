// Errors thrown by the client. Server error body (spec §5): { error: { code, message, details? } }.

export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    /** From `Retry-After` on 429. */
    readonly retryAfterSec?: number,
  ) {
    super(message);
    // Enumerable, so a failed queued write keeps its message when persisted to storage (JSON).
    Object.defineProperty(this, "message", { value: message, enumerable: true });
  }
}

/** fetch itself failed (offline, DNS, CORS, server unreachable). */
export class NetworkError extends Error {
  override name = "NetworkError";
  constructor(cause: unknown) {
    super("Network request failed", { cause });
  }
}

export const isApiError = (e: unknown, code?: string): e is ApiError =>
  e instanceof ApiError && (code === undefined || e.code === code);
