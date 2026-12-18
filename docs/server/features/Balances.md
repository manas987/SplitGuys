# Balances (server)

> The dashboard summary: per-currency totals, per-person balances, per-group balances. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Balances/handlers.ts` | `get` |
| `.../balancesService.ts` | `getBalances(db, me)` |
| `apps/web/src/app/api/balances/route.ts` | `GET` |

## How it works
1. In parallel: `balancesWith(me)` (core `friendBalances` over my ledger), `listFriends(me)`, `listGroups(me)`.
2. `friends` = my friends ∪ anyone else I have a non-zero balance with (e.g. a group co-member who isn't a friend), sorted by name then id.
3. `totals` = core `totals(bal)` per currency: `owedToMeMinor`, `iOweMinor`, `netMinor`.
4. `groups` = each non-deleted group I'm in with `myBalances`.

## API / interface
| Method | Path | Auth | Output |
|---|---|---|---|
| GET | `/api/balances` | yes | `Balances {totals[], friends: Friend[], groups: {groupId, name, balances}[]}` |

## Rules and invariants
- Never converts currencies; clients may show a "≈" combined row with core `combineTotals` and `/api/fx` ([../../architecture/money-and-splits.md](../../architecture/money-and-splits.md)).
- Soft-deleted expenses and expenses in soft-deleted groups don't count (`shared/ledger.ts`).
- Totals are built from per-friend balances, not group simplified debts.

## Tests
`Balances/balancesService.test.ts`: totals per currency, group-only people included, groups with my balances; route 200/401.

## Gotchas
- Costs one detail query set per group (via `listGroups`); fine for small users.

## Known issues
B-10, B-11.
