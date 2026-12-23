// Platform-neutral fetch wrapper (browser + React Native): no DOM-only or Node-only APIs.
// Money stays as decimal strings on the wire; this layer never touches bodies' values.
import { ApiError, NetworkError } from "./errors.ts";

export type ClientOptions = {
  /** Origin of the API server; "" for same-origin web. Paths get `/api` prepended. */
  baseUrl: string;
  /** Web cookie mode: pass "include". */
  credentials?: RequestCredentials;
  /** Mobile bearer mode. */
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Mobile bearer mode: stores the token from a sign-in before that call resolves, so writes resent on sign-in carry it. */
  onToken?: (token: string) => unknown;
  /** Called on 401 UNAUTHENTICATED (expired/missing session) with the token the request carried (null: none). */
  onUnauthorized?: (tokenSent: string | null) => void;
  fetch?: typeof fetch;
  /** A request with no answer by then fails as a NetworkError (uploads get 4×). */
  timeoutMs?: number;
};

export type Query = Record<string, string | number | boolean | null | undefined>;
export type RequestOptions = { body?: unknown; query?: Query; signal?: AbortSignal; timeoutMs?: number };
export type Method = "GET" | "POST" | "PATCH" | "DELETE";
export type Client = ReturnType<typeof createClient>;

function queryString(query: Query = {}): string {
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

/** Retry-After is seconds or an HTTP date; anything else is ignored. */
function retryAfter(v: string | null): number | undefined {
  if (v === null || v.trim() === "") return undefined;
  if (/^\d+$/.test(v.trim())) return Number(v);
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

async function toApiError(res: Response): Promise<ApiError> {
  const retryAfterSec = retryAfter(res.headers.get("Retry-After"));
  try {
    const { error } = (await res.json()) as { error: { code: string; message: string; details?: unknown } };
    return new ApiError(res.status, error.code, error.message, error.details, retryAfterSec);
  } catch {
    return new ApiError(res.status, "INTERNAL", `HTTP ${res.status}`, undefined, retryAfterSec);
  }
}

export function createClient(opts: ClientOptions) {
  const url = (path: string) => `${opts.baseUrl}${path}`;

  async function request<T = unknown>(method: Method, path: string, o: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    let body: BodyInit | undefined;
    if (o.body instanceof FormData) body = o.body; // runtime sets multipart boundary
    else if (o.body !== undefined) {
      body = JSON.stringify(o.body);
      headers["Content-Type"] = "application/json";
    }
    const token = await opts.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    // A stalled request (half-open connection) must not block the write queue forever.
    const ctl = new AbortController();
    const ms = o.timeoutMs ?? (opts.timeoutMs ?? 30_000) * (body instanceof FormData ? 4 : 1);
    let timedOut = false;
    const timer = setTimeout(() => ((timedOut = true), ctl.abort()), ms);
    const onAbort = () => ctl.abort();
    o.signal?.addEventListener("abort", onAbort);
    if (o.signal?.aborted) ctl.abort();
    let res: Response;
    let text: string;
    // The timeout covers the body too: headers then a stalled or dropped body is no connection either (hunt #37).
    try {
      res = await (opts.fetch ?? fetch)(url(`/api${path}${queryString(o.query)}`), {
        method,
        headers,
        body,
        credentials: opts.credentials,
        signal: ctl.signal,
      });
      if (!res.ok) {
        const err = await toApiError(res);
        if (err.code === "UNAUTHENTICATED") opts.onUnauthorized?.(token ?? null);
        throw err;
      }
      text = res.status === 204 ? "" : await res.text();
      if (timedOut) throw new NetworkError(new Error("timeout"));
    } catch (e) {
      if (e instanceof ApiError || e instanceof NetworkError) throw e;
      if (!timedOut && (e as { name?: string })?.name === "AbortError") throw e;
      throw new NetworkError(e);
    } finally {
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", onAbort);
    }
    if (res.status === 204) return undefined as T;
    try {
      return (text ? JSON.parse(text) : undefined) as T;
    } catch (e) {
      // Not our server answering (e.g. a Wi-Fi login page): treat like no connection so queued writes wait and retry.
      throw new NetworkError(e);
    }
  }

  return { request, url };
}
