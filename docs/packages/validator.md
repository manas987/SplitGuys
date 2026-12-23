# @repo/validator

> Zod request schemas (shared by server routes and clients) and plain-TS response types. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `packages/validator/src/index.ts` | re-exports schemas; `export type *` from `responses.ts` |
| `common.ts` | primitives: ids, currency, money strings, dates, paging, email, name |
| `auth.ts` | sign-in, profile, delete-account bodies |
| `friends.ts`, `groups.ts`, `expenses.ts`, `comments.ts`, `imports.ts` | per-feature bodies and queries |
| `responses.ts` | every response shape and `ErrorCode` |

Imports: `@repo/validator` (schemas), `@repo/validator/responses` (types; the `./*` export maps to `src/*.ts`).

## How it works
Routes pass a schema to `route({ body, query })` (`apps/web/src/server/http/route.ts`); zod parses and transforms (money strings → bigint, email → lower case, names trimmed). A `ZodError` becomes 400 `VALIDATION_ERROR` with `z.flattenError` details. Clients reuse the same schemas for form validation and the response types for typing.

## API / interface
### common.ts
- `Uuid` z.uuid, lower-cased (ids are compared as text in Maps and lock keys).
- `CurrencyCode` string refined by core `isCurrency`.
- `MinorString` `^(0|[1-9]\d{0,11})$` → bigint (no leading zeros, ≤12 digits).
- `AmountMinor` MinorString with `0 < v ≤ 100000000000`.
- `SignedMinorString` optional leading `-` → bigint.
- `IsoDate` ISO date with year ≥ 1900.
- `PageQuery {limit 1..50 (default 20), cursor? ≤200 chars}`.
- `Email` ≤254, lower-cased. `Name` trimmed 1..100.

### auth.ts
- `AuthStart {email}`.
- `VerifyCode {email, code: 6 digits, name?, client: "web"|"mobile" (default web)}`.
- `UpdateMe {name?, defaultCurrency?}`.
- `DeleteAccount {code}`.

### friends.ts / groups.ts / comments.ts
- `AddFriend {email, name?}` (name needed for unknown emails, enforced in service).
- `GroupType` enum home/trip/couple/other.
- `CreateGroup {name, type=other, defaultCurrency?, memberIds ≤50 = []}`.
- `UpdateGroup {name?, type?, simplifyDebts?, defaultCurrency?}`.
- `AddMember {userId} | {email, name?}`.
- `CreateComment {id?, content 1..1000 trimmed}`.

### expenses.ts
- `Payer {userId, amountMinor: MinorString}`.
- `Split` discriminated union on `type`: `equal {userIds 1..50}`, `exact {entries[{userId, amountMinor}]}`, `percent {entries[{userId, basisPoints 0..10000}]}`, `shares {entries[{userId, shares 0..1000}]}`, `adjustment {entries[{userId, adjustmentMinor signed}]}`. Entries 1..50.
- `ExpenseInput {id?, groupId|null, description 1..140, details? ≤2000, category (isCategory, default general), currencyCode, amountMinor, date, payers (exactly 1), split}`.
- `ExpenseUpdate` (PATCH): `ExpenseInput` with payers 1..50 (only to keep an import's payers) and optional `baseUpdatedAt`.
- `ExpenseListQuery` = PageQuery + `groupId?`, `friendId?`.
- `PaymentInput {id?, groupId|null, fromUserId, toUserId (≠ from), amountMinor, currencyCode, date, details?}`.

### imports.ts
- `ImportPreviewInput {csv ≤2,000,000 chars}`.
- `ImportPerson {kind:"me"} | {kind:"user", userId} | {kind:"email", email, name}`.
- `ImportSplitwiseInput {csv, groupName, people 2..50}`.

### responses.ts (types only)
`UserStatus`, `User`, `PublicUser` (id, name, email, status), `AuthResponse`, `Money` (signed, + = owed to me), `Debt`, `Friend`, `FriendDetail` (+ per-group balances, optional `recordedPaymentIds`), `Group`, `GroupDetail` (+ memberBalances, originalDebts, simplifiedDebts, `totals: GroupTotal[]`, optional `recordedPaymentIds`: my newest 20 payments there, read before the balances, B-116), `GroupTotal {currencyCode, spentMinor, myShareMinor}`, `SplitInputJson`, `Receipt {id, url}`, `Expense` (shares, users, receipt, commentsCount, myNetMinor, audit fields), `Comment`, `ActivityType` (14), `Activity` (with `myEffect`), `Balances {totals, friends, groups}`, `Page<T> {items, nextCursor}`, `Health`, `ErrorCode` (20 codes), `ErrorBody`, `ImportPersonSuggestion`, `ImportPreview`, `ImportResult`, `SpendingRow`, `GroupInvite`, `InvitePreview`.

## Rules and invariants
- Every `*Minor` field on the wire is a decimal-integer string; schemas transform to bigint server-side.
- Request schemas are the single source for limits that the DB also enforces (lengths, amount range).
- `ErrorCode` must list every code the server throws (`server/http/errors.ts` uses it as a type).

## Tests
`common.test.ts`, `auth.test.ts`, `comments.test.ts`, `expenses.test.ts`, `friends.test.ts`, `groups.test.ts` in `packages/validator/src`. No test for `imports.ts`.

## Gotchas
- `Payer.amountMinor` allows `"0"`; `computeShares` requires at least one positive payer.
- Category validity is only checked here (no SQL CHECK).
- `UUID_RE` (any 8-4-4-4-12 id; route params, cursors, join links) and `MAX_RECEIPT_BYTES` (4 MB, under Vercel's 4.5 MB body cap) live in `common.ts`, shared by server, web and mobile.

## Known issues
None.
