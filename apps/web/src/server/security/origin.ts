import { bearerToken } from "../http/auth";
/**
 * CSRF check for non-GET/HEAD requests (§9). Bearer requests skip (no ambient credential).
 * Otherwise a present Origin must equal appOrigin exactly ("null" never matches);
 * a missing Origin is rejected only when the session cookie is present.
 */
export function checkOrigin(req: Request, allowed: string | string[]): boolean {
  if (bearerToken(req)) return true;
  const origin = req.headers.get("origin");
  if (origin !== null) return (Array.isArray(allowed) ? allowed : [allowed]).includes(origin);
  return !/(?:^|;)\s*sw_session=/.test(req.headers.get("cookie") ?? "");
}

/**
 * APP_ORIGIN plus the deployment's own Vercel domains (system env vars Vercel sets at runtime), so the
 * production address keeps working even if APP_ORIGIN is mistyped. Only this project's own hosts are added.
 */
export function appOrigins(appOrigin: string, e: Record<string, string | undefined> = process.env): string[] {
  const vercel = [e.VERCEL_PROJECT_PRODUCTION_URL, e.VERCEL_URL, e.VERCEL_BRANCH_URL].filter(Boolean).map((h) => `https://${h}`);
  return [...new Set([appOrigin, ...vercel])];
}
