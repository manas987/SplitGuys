/**
 * CSRF check for non-GET/HEAD requests (§9). Bearer requests skip (no ambient credential).
 * Otherwise a present Origin must equal appOrigin exactly ("null" never matches);
 * a missing Origin is rejected only when the session cookie is present.
 */
export function checkOrigin(req: Request, appOrigin: string): boolean {
  if (/^Bearer \S/.test(req.headers.get("authorization") ?? "")) return true;
  const origin = req.headers.get("origin");
  if (origin !== null) return origin === appOrigin;
  return !/(?:^|;)\s*sw_session=/.test(req.headers.get("cookie") ?? "");
}
