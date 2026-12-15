// Exchange rates for display-only conversion, from open.er-api.com (free, no key, ~160 currencies, daily).
// Nothing about the user is sent. Cached in memory per server instance for 12h; a failed refresh keeps the last good copy.
import { HttpError } from "../../http/errors";

export type FxRates = { base: "USD"; rates: Record<string, number>; updatedAt: string };

/** Test seam. */
export const fxIO: { fetch: typeof fetch } = { fetch };

const TTL = 12 * 3600_000;
let cache: { at: number; value: FxRates } | null = null;
export const resetFx = () => { cache = null; };

export async function getRates({ force = false } = {}): Promise<FxRates> {
  if (cache && !force && Date.now() - cache.at < TTL) return cache.value;
  try {
    const r = await fxIO.fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(5000) });
    const j = (await r.json()) as { result?: string; time_last_update_unix?: number; rates?: Record<string, number> };
    if (!r.ok || j.result !== "success" || !j.rates) throw new Error(`fx ${r.status}`);
    cache = { at: Date.now(), value: { base: "USD", rates: j.rates, updatedAt: new Date((j.time_last_update_unix ?? 0) * 1000).toISOString() } };
  } catch (e) {
    console.error("[fx] refresh failed", e);
    if (!cache) throw new HttpError(503, "FX_UNAVAILABLE", "Exchange rates are unavailable right now");
  }
  return cache.value;
}
