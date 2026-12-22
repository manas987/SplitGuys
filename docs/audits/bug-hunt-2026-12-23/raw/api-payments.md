# api-payments: POST /api/payments

All paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. Traced by reading code; nothing was run against a database.

### [high] Simplified group: a debt already settled by the suggested payment can be paid again
- Where: apps/web/src/server/features/Payments/paymentsService.ts:58-61 (`max` over `originalDebts` and `simplifiedDebts`)
- Trigger: simplify on; B paid 10 for A, C paid 10 for B. Group suggests A→C 10; A pays it (all nets zero). `originalDebts` still holds A→B 10 (also B→C, C→A), so B's friend page offers "A owes you 10". POST `{groupId, from: A, to: B, amountMinor: "1000"}`.
- Impact: 201. A is now +10 and B -10 in a group that was settled: A has paid twice and B now owes A. B-40's "never more than is owed" does not hold. roadmap-v3 B9 covers only the friend-balance display mismatch, not the server accepting the money.
- Confidence: high
- Fix idea: in simplified groups cap the direct debt by the parties' nets: `max(simplified, min(direct, -net(from), net(to)))`, floored at 0.

### [high] With simplify off, a member who left at net zero leaves debts that can never be paid
- Where: apps/web/src/server/features/Groups/membersService.ts:64-65 (removal checks nets only) with paymentsService.ts:38 (both parties must be members) and :58-61 (only pairwise debts count)
- Trigger: group with simplify off (the default). A owes B 10, B owes C 10. B's net is 0, so B can leave (or delete their account). The group still lists A→B and B→C.
- Impact: paying either is 422 NOT_PARTICIPANT_ELIGIBLE; A→C is 422 OVERPAYMENT (direct debt 0). A stays -10 and C +10, so the group cannot be deleted and neither can leave. Workaround only if someone knows to turn simplify on (or B rejoins).
- Confidence: high
- Fix idea: when pairwise debts involve a non-member (or always, as a fallback), also offer and accept net-based simplified debts among current members.

### [medium] Simplified group: concurrent payments on different pairs both pass the cap
- Where: apps/web/src/server/features/Payments/paymentsService.ts:37 (advisory lock keyed per pair), lockEligible takes only shared user locks
- Trigger: same data as the first finding, before any payment. Two requests at once: A→B 10 (from B's friend page) and A→C 10 (group suggestion).
- Impact: different lock keys, so both read the old ledger and both insert; A pays 20 against a net debt of 10. Fixing only the first finding's cap does not close this race.
- Confidence: high
- Fix idea: lock per group (`pay:<groupId>`); keep the per-pair key only for non-group payments.

### [low] An upper-case groupId gets a different payment lock, so two payments can both pay one debt
- Where: apps/web/src/server/features/Payments/paymentsService.ts:37; packages/validator/src/common.ts:4 (`z.uuid()` keeps the case)
- Trigger: a hand-made client sends two concurrent payments for one 10 debt, one with the groupId lower-case and one upper-case. SQL matches both as uuids; `hashtext` of the lock string differs.
- Impact: both pass `requireOwed`; the debt is paid twice. The shipped apps send server-given (lower-case) ids.
- Confidence: high
- Fix idea: lower-case ids in the `Uuid` schema (or `$1::uuid::text` in the lock key).

### [low] A NUL character in `details` returns 500 instead of 400
- Where: packages/validator/src/common.ts (`OptionalText`), used by `PaymentInput.details`; stored by apps/web/src/server/features/Expenses/expenseWrite.ts (insert)
- Trigger: POST a valid, owed payment with `"details": "a\u0000b"`.
- Impact: Postgres rejects the byte, giving 500 INTERNAL; a queued client treats 500 as transient and retries. The shipped settle screens send no details.
- Confidence: medium (Postgres behaviour, not run)
- Fix idea: refuse `\u0000` in `OptionalText`.
