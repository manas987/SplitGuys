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
  /** Called on 401 UNAUTHENTICATED (expired/missing session). */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
};

export type Query = Record<string, string | number | boolean | null | undefined>;
export type RequestOptions = { body?: unknown; query?: Query; signal?: AbortSignal };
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

    let res: Response;
    try {
      res = await (opts.fetch ?? fetch)(url(`/api${path}${queryString(o.query)}`), {
        method,
        headers,
        body,
        credentials: opts.credentials,
        signal: o.signal,
      });
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") throw e;
      throw new NetworkError(e);
    }

    if (!res.ok) {
      const err = await toApiError(res);
      if (err.code === "UNAUTHENTICATED") opts.onUnauthorized?.();
      throw err;
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    try {
      return (text ? JSON.parse(text) : undefined) as T;
    } catch (e) {
      // Not our server answering (e.g. a Wi-Fi login page): treat like no connection so queued writes wait and retry.
      throw new NetworkError(e);
    }
  }

  return { request, url };
}
