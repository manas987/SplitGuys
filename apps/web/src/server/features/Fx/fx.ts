// Exchange rates for display-only conversion, from open.er-api.com (free, no key, ~160 currencies, daily).
// Nothing about the user is sent. Cached in memory per server instance for 12h; a failed refresh keeps the last good copy.
import { HttpError } from "../../http/errors";

export type FxRates = { base: "USD"; rates: Record<string, number>; updatedAt: string };

/** Test seam. */
export const fxIO: { fetch: typeof fetch } = { fetch };

const TTL = 12 * 3600_000;
const RETRY = 5 * 60_000; // after a failed refresh, serve the old copy this long before trying again
let cache: { at: number; value: FxRates } | null = null;
let inflight: Promise<FxRates> | null = null;
export const resetFx = () => { cache = null; inflight = null; };

const clean = (rates: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(rates).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v > 0)) as Record<string, number>;

export function getRates({ force = false } = {}): Promise<FxRates> {
  if (cache && !force && Date.now() - cache.at < TTL) return Promise.resolve(cache.value);
  // One refresh at a time per instance: a cold start or expiry doesn't stampede the provider.
  inflight ??= refresh().finally(() => { inflight = null; });
  return inflight;
}

async function refresh(): Promise<FxRates> {
  try {
    const r = await fxIO.fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(5000) });
    const j = (await r.json()) as { result?: string; time_last_update_unix?: number; rates?: Record<string, unknown> };
    if (!r.ok || j.result !== "success" || !j.rates) throw new Error(`fx ${r.status}`);
    const rates = clean(j.rates);
    // A "success" with no usable rates must not replace the last good copy for 12 h (hunt #86).
    if (rates.USD !== 1 || Object.keys(rates).length < 2) throw new Error("fx: no usable rates");
    cache = { at: Date.now(), value: { base: "USD", rates, updatedAt: new Date((j.time_last_update_unix ?? 0) * 1000).toISOString() } };
  } catch (e) {
    console.error("[fx] refresh failed", e);
    if (!cache) throw new HttpError(503, "FX_UNAVAILABLE", "Exchange rates are unavailable right now");
    cache.at = Date.now() - TTL + RETRY; // keep serving the last good copy; try again in a few minutes
  }
  return cache.value;
}
