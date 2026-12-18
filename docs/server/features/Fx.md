# Fx (server)

> Exchange rates for display-only "≈" totals. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Fx/fx.ts` | `getRates({force?})`, `resetFx`, `fxIO` (test seam), `FxRates` |
| `.../handlers.ts` | `get` |
| `apps/web/src/app/api/fx/route.ts` | `GET` (auth) |

## How it works
1. `getRates()` returns the in-memory cache if younger than 12 h.
2. Otherwise fetch `https://open.er-api.com/v6/latest/USD` (5 s timeout). Success needs `result === "success"` and `rates`. Stores `{base: "USD", rates, updatedAt}`.
3. A failed refresh logs and keeps the last good copy; no copy at all → 503 `FX_UNAVAILABLE`.
4. Clients: `queries.fx` (staleTime 6 h, retry 1) → core `convertMinor` / `combineTotals` / `summarizeSpending`.

## API / interface
| Method | Path | Auth | Output | Errors |
|---|---|---|---|---|
| GET | `/api/fx` | yes | `{base: "USD", rates: Record<string, number>, updatedAt}` | 401, 503 `FX_UNAVAILABLE` |

## Rules and invariants
- Display only: never stored, never used to settle (core `fx.ts` `ponytail:` note).
- No user data is sent to the provider.
- Cache is per server instance; cold instances fetch again.

## Tests
`Fx/fx.test.ts` (cache, failure fallback, 503). Core maths in `packages/core/src/fx.test.ts`.

## Gotchas
- Live-sync pings invalidate the fx query too, causing extra refetches (B-26).

## Known issues
B-26, F-10.
