import { UUID_RE } from "@repo/validator";
import type { User } from "@repo/validator/responses";
import { z } from "zod";
import { env } from "../env";
import { appOrigins, checkOrigin } from "../security/origin";
import { rateLimit } from "../security/rateLimit";
import { resolveUser, sessionToken } from "./auth";
import { SESSION_COOKIE, clearSessionCookie, readCookie } from "./cookies";
import {
  HttpError,
  badRequest,
  errorResponse,
  notFound,
  unauthenticated,
} from "./errors";
import { json, noContent } from "./json";

export type Schema = z.ZodType | undefined;
type Out<S extends Schema> = S extends z.ZodType ? z.output<S> : undefined;
type RateLimitOpt = {
  name: string;
  limit: number;
  windowMs: number;
  per?: "client" | "user";
};

export type Ctx<A extends boolean, B extends Schema, Q extends Schema> = {
  req: Request;
  user: A extends true ? User : null;
  body: Out<B>;
  query: Out<Q>;
  params: Record<string, string>;
  requestId: string;
};
/** Ctx of an authenticated route: `AuthCtx<typeof Body, typeof Query>`. */
export type AuthCtx<B extends Schema = undefined, Q extends Schema = undefined> = Ctx<true, B, Q>;
type NextCtx = { params: Promise<Record<string, string>> };

/** Shared cap for writes that log activity and ping members (edit/delete/restore/remove…): no flooding feeds. */
export const WRITE_LIMIT: RateLimitOpt = { name: "write", limit: 600, windowMs: 3_600_000, per: "user" };


let warnedNoProxy = false;
/**
 * Rate-limit key. TRUST_PROXY: the rightmost x-forwarded-for entry (appended by our proxy; earlier
 * entries are client-controlled; on Vercel the edge overwrites the header with the client IP). Otherwise one shared "local" bucket (fine in dev/test; warns in production).
 */
export function clientKey(req: Request): string {
  if (env().TRUST_PROXY) return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  if (process.env.NODE_ENV === "production" && !warnedNoProxy) {
    warnedNoProxy = true;
    console.warn("TRUST_PROXY is not set: all clients share one rate-limit bucket. Run behind a proxy and set TRUST_PROXY=true.");
  }
  return "local";
}

async function limit(opt: RateLimitOpt, who: string) {
  const r = await rateLimit(`${opt.name}:${who}`, opt);
  if (!r.ok)
    throw new HttpError(429, "RATE_LIMITED", "Too many requests", undefined, {
      "Retry-After": String(r.retryAfterSec),
    });
}

/** The 401 came from a dead sw_session cookie (not a Bearer): clear it, or proxy.ts keeps bouncing /login → /dashboard. */
function staleCookie(req: Request): Record<string, string> | undefined {
  const cookie = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  return cookie && sessionToken(req) === cookie ? { "set-cookie": clearSessionCookie() } : undefined;
}

/** Largest JSON body: the 2 MB CSV import plus its people. Platform limits (Vercel 4.5 MB) are not relied on. */
const MAX_JSON = 3 * 1024 * 1024;
const tooBig = () => new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");

async function readJson(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").startsWith("application/json"))
    throw new HttpError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Expected application/json",
    );
  if (Number(req.headers.get("content-length") ?? 0) > MAX_JSON) throw tooBig();
  const text = await req.text();
  if (text.length > MAX_JSON) throw tooBig();
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw badRequest("Malformed JSON");
  }
  if (badText(v)) throw badRequest("Text can't contain a NUL character or a broken emoji");
  return v;
}

/** Postgres text/jsonb rejects NUL and lone surrogates (a 500): any string in the input with one is a 400. */
function badText(v: unknown): boolean {
  if (typeof v === "string") return v.includes("\0") || !v.isWellFormed();
  if (Array.isArray(v)) return v.some(badText);
  if (v && typeof v === "object") return Object.entries(v).some(([k, x]) => badText(k) || badText(x));
  return false;
}

/** Only the request's own input is a 400; any other ZodError (an env var, a bug) is a logged 500. */
function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw badRequest("Invalid request", z.flattenError(r.error));
  return r.data;
}

/**
 * Wraps a handler (§5): origin check → rate limit → user → zod body/query → handler →
 * bigint-safe JSON → error mapping. Handler returns data (200), a Response, or undefined (204).
 */
export function route<
  A extends boolean,
  B extends Schema = undefined,
  Q extends Schema = undefined,
>(
  opts: { auth: A; body?: B; query?: Q; rateLimit?: RateLimitOpt },
  handler: (ctx: Ctx<A, B, Q>) => unknown,
): (req: Request, next?: NextCtx) => Promise<Response> {
  return async (req, next) => {
    const requestId = crypto.randomUUID();
    try {
      if (
        req.method !== "GET" &&
        req.method !== "HEAD" &&
        !checkOrigin(req, appOrigins(env().APP_ORIGIN))
      )
        throw new HttpError(
          403,
          "CSRF_REJECTED",
          "Cross-origin request rejected",
        );
      const rl = opts.rateLimit;
      if (rl && rl.per !== "user") await limit(rl, clientKey(req));
      const user = opts.auth ? await resolveUser(req) : null;
      if (opts.auth && !user) throw unauthenticated(staleCookie(req));
      if (rl?.per === "user") await limit(rl, user?.id ?? clientKey(req));
      const raw = (await next?.params) ?? {};
      if (!Object.values(raw).every((p) => UUID_RE.test(p))) throw notFound(); // every §5 path param is a uuid
      // Lower-case once: Postgres returns lower-case uuids, and Map keys / advisory-lock hashes are case-sensitive.
      const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.toLowerCase()]));
      const body = opts.body ? parse(opts.body, await readJson(req)) : undefined;
      const q = opts.query ? Object.fromEntries(new URL(req.url).searchParams) : undefined;
      if (q && badText(q)) throw badRequest("Text can't contain a NUL character or a broken emoji");
      const query = opts.query ? parse(opts.query, q) : undefined;
      const out = await handler({
        req,
        user,
        body,
        query,
        params,
        requestId,
      } as Ctx<A, B, Q>);
      if (out instanceof Response) return out;
      return out === undefined ? noContent() : json(out);
    } catch (e) {
      return errorResponse(e, requestId);
    }
  };
}
