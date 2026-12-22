# api-health: GET /api/health

### [low] Connect timeout is retried, so an unreachable DB takes about 20 s to report instead of failing fast at 10 s
- Where: apps/web/src/server/db/client.ts:21 (10 s `connectionTimeoutMillis`, "Fail fast"), :25-29 (`isDead` / `retryDead`), :47 (read queries wrapped)
- Trigger: Postgres/Neon does not answer the TCP/TLS/startup handshake. pg-pool (node_modules/pg-pool/index.js:276) throws "Connection terminated due to connection timeout", which matches `isDead`'s `/Connection terminated/`, so `SELECT 1` is run a second time with another 10 s wait.
- Impact: /api/health answers 500 only after about 20 s. Monitors with a shorter timeout see a timeout instead of the 500. The same doubling applies to every read query and to `withTx`'s BEGIN during an outage.
- Confidence: high (traced; not reproduced against a live DB)
- Fix idea: in `isDead`, return false when the message includes "connection timeout".

### [low] Public, unthrottled endpoint runs a DB query on every hit
- Where: apps/web/src/app/api/health/route.ts:4; apps/web/src/server/features/Health/handlers.ts:5
- Trigger: anyone (no auth, no `rateLimit`) calls GET /api/health in a loop, or a frequent uptime monitor does.
- Impact: each call takes a pool slot (default max 5 per instance) and reaches Postgres, competing with real requests on that instance and keeping Neon compute from auto-suspending (compute cost).
- Confidence: medium (the code path is certain; the practical impact depends on traffic and Neon plan)
- Fix idea: cache a successful result in memory for a few seconds (a DB-backed `rateLimit` would not help, as it queries the DB too).

## Checked, no issue
- Caching: not statically prerendered or cached (no `dynamic`/`revalidate` export; Next `isStaticGenEnabled` is false; absent from the existing local prerender manifest).
- Info leaks: success body is only `{ok:true}`; failures return the generic `INTERNAL` body with a requestId, details go to server logs only.
- Proxy matcher does not touch /api; origin check is skipped for GET/HEAD; no params or input are parsed.
- Clients: `api.health()` has no caller in the web or mobile app; Playwright's webServer readiness probe and the deploy doc's curl depend on it; `authz.test.ts` and `handlers.test.ts` cover public 200.
- `SELECT 1` does not verify the schema or migrations (consistent with the documented "liveness + database check").
