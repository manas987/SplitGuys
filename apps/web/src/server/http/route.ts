import type { User } from "@repo/validator/responses";
import type { z } from "zod";
import { env } from "../env";
import { checkOrigin } from "../security/origin";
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
  /** Skip when TRUST_PROXY is off: a single shared "local" bucket would let anyone exhaust it for everyone. */
  onlyBehindProxy?: boolean;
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let warnedNoProxy = false;
/**
 * Rate-limit key. TRUST_PROXY: the rightmost x-forwarded-for entry (appended by our proxy; earlier
 * entries are client-controlled). Otherwise one shared "local" bucket (fine in dev/test; warns in production).
 */
export function clientKey(req: Request): string {
  if (env().TRUST_PROXY) return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  if (process.env.NODE_ENV === "production" && !warnedNoProxy) {
    warnedNoProxy = true;
    console.warn("TRUST_PROXY is not set: all clients share one rate-limit bucket. Run behind a proxy and set TRUST_PROXY=true.");
  }
  return "local";
}

function limit(opt: RateLimitOpt, who: string) {
  const r = rateLimit(`${opt.name}:${who}`, opt);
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

async function readJson(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").startsWith("application/json"))
    throw new HttpError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Expected application/json",
    );
  try {
    return await req.json();
  } catch {
    throw badRequest("Malformed JSON");
  }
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
        !checkOrigin(req, env().APP_ORIGIN)
      )
        throw new HttpError(
          403,
          "CSRF_REJECTED",
          "Cross-origin request rejected",
        );
      const rl = opts.rateLimit;
      if (rl && rl.per !== "user" && !(rl.onlyBehindProxy && !env().TRUST_PROXY)) limit(rl, clientKey(req));
      const user = opts.auth ? await resolveUser(req) : null;
      if (opts.auth && !user) throw unauthenticated(staleCookie(req));
      if (rl?.per === "user") limit(rl, user?.id ?? clientKey(req));
      const params = (await next?.params) ?? {};
      if (!Object.values(params).every((p) => UUID.test(p))) throw notFound(); // every §5 path param is a uuid
      const body = opts.body ? opts.body.parse(await readJson(req)) : undefined;
      const query = opts.query
        ? opts.query.parse(Object.fromEntries(new URL(req.url).searchParams))
        : undefined;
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
