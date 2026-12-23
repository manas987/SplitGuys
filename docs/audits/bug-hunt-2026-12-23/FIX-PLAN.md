# Fix plan for the 2026-12-23 bug hunt

Last verified: 2026-12-23

The issue numbers (#1–#99) match the unique-issue list in the hunt summary. The file and line references are in [raw/](raw/).

## Rules for every fix (how we avoid new bugs)

1. **Find the root cause once.** Before editing, grep every caller of the function being changed. Fix it in the shared place: route(), the api-client hook or the core helper. Don't patch each screen separately.
2. **TDD.** Write a failing test that reproduces the bug first, then the fix. The test stays as a regression test.
3. **Small commits.** Each commit is one issue or one tight group of issues, with its own tests, docs and backlog row.
4. **Gate after every phase:**
   - `bun run check-size`
   - `bun run check-types`
   - `bun run lint`
   - `bun run test`
   - `bun run e2e`
   - `/code-review` on the phase's diff

   I fix anything that fails before starting the next phase.
5. **Old apps keep working.** Phones in the field run the old APK.
   - Server changes may only add things: new error codes, extra checks, new optional fields.
   - Nothing an old client sends may start failing, except requests that were already bugs.
   - The web/API deploys first. The APK ships after it.
6. **The database.** Migrations go through the normal `db:migrate` deploy path only. I never touch the production DB, and never seed it or write to it.
7. **Re-hunt.** At the end of each phase, a fresh read-only agent re-hunts only the files that changed, looking for regressions. The phase isn't done until it comes back clean.
8. **Out of scope.** No refactors or "while I'm here" changes beyond the issue being fixed.

## Phase 0: baseline (before any fix)

- Commit the current uncommitted work on its own (it's already verified green):
  - B1–B8 and the invite limits
  - mobile import
  - roadmap-v3 and the Play Store doc
  - this report

  That way each fix diff is clean and easy to revert.
- Record a green baseline of all the gates.

## Phase 1: the three criticals (smallest diffs, biggest impact)

| # | Fix | Test first |
|---|---|---|
| C1 (#1) | In `route()`, lower-case UUID path params once before passing them to the handler. This also fixes the advisory locks and the comment scrub for every route. | Server test: DELETE member with an upper-case id while the user has a balance → 409. Lock test with mixed case. |
| C2 (#12) | `ExpenseFormScreen`: keep the key the form was **built for** in a ref, and return `f` only when it matches the current key. | Unit test of the extracted form-for-key helper: G1→G2→G1 ends with the G1 form and the original people. |
| C3 (#28) | Store the token before `resendUnauthorized` runs (a hook-level `onSuccess` that awaits `tokenStore.set`). `onUnauthorized` ignores a 401 from a request that didn't carry the current token. | Port the agent's repro (`scratchpad/xauth/order.test.ts`) into api-client tests. The stored token after re-login must be non-null. |

Ship: deploy the web, then build a new APK.

## Phase 2: ledger rules on the server (needs decision D1)

All the money fixes go in one place, `Payments/paymentsService.ts` + `Groups/membersService.ts` + `Me`/`Friends` delete paths.

1. **#3, paying twice.** In a group, cap a payment by both parties' nets as well: `min(-net(from), net(to))`, floored at 0. A single test covers both double-payment paths: settle the simplified debt, then try the old direct debt → 409.
2. **#2, stranded debts** (per D1):
   - **Option A (recommended):** leave, remove, account deletion and remove-friend check **every pairwise debt**, not only the net. One shared `hasOpenDebts(userId, scope)` helper is used by all four paths. Already-stranded debts (from the bug) get a fallback: when a pairwise debt involves a non-member, `/balances` and payments use net-based debts among the current members, so old data can still be settled.
   - **Option B:** always settle on simplified (net) debts in groups. This is a bigger change in behaviour and UI.
3. **#4:** a zero share doesn't count as being part of the expense, for the "creator involved" and "≥ 2 people" rules. Validator + service, with tests for both.
4. **#5:** restoring or editing a non-group expense must not recreate a removed friendship. Restore uses the same access check as edit and delete.
5. **Races:**
   - Payments take a lock on the whole group's ledger, not one per pair, so concurrent payments can't both pass the cap.
   - A payment racing an expense edit is re-checked inside the transaction.
   - Restoring a deleted payment goes through the overpay cap.
6. **Simplify off after settling** (part of #3): covered by the cap in step 1, plus a test.

Compatibility: old apps get 409 with existing codes (`BALANCE_NOT_ZERO`, overpay), which they already show.

## Phase 3: server hardening (no UI)

- **Locks and account deletion (#58–#61, #65, #66):**
  - one helper locks the target user(s) in a fixed order, used by add-friend, add-member, import, create group, join and delete;
  - all access checks move inside the transaction;
  - group-level writes lock the group row;
  - when the last member leaves, the group is soft-deleted.
- **Deadlocks (#59):** a single lock order (users by id, then group), with a test that runs delete and an expense save concurrently.
- **Import (#67–#71):**
  - reject files with more than 200 people (D5) before the row loop;
  - cap the cell length before the regex;
  - cap the size of the skipped-row list;
  - `totalsMatch = false` when any skipped row has an amount;
  - drop the "Total balance" check on real rows;
  - validate dates with IsoDate;
  - take user locks;
  - make the duplicate check content-based;
  - make "Already imported" ignore groups you've left;
  - raise the client timeout above the server's 60 s.
- **Input (#82):** one validator rule rejects NUL and lone surrogates in every text field (→ 400). Strict check on `baseUpdatedAt`. Limit on comments per request. Cap the length of `?q=`.
- **Migration:** add an index on `activities.expense_id`.
- **Mail and sign-in (#44–#47, #57):**
  - an app-wide cap on code emails per day;
  - limits per IP and per email, so one person can't lock out another;
  - a failed send doesn't use up quota and returns an error;
  - aliases normalised for the invite cap;
  - invites sent after the commit, with a retry, and never turning a saved write into a 500.
- **Live sync (#39–#43):**
  - moving or editing an expense pings the old group and the removed people;
  - deletion pings friends outside shared groups;
  - large groups get batched publishes;
  - a token 503 retries with back-off instead of turning live sync off.
- **Activity (#73, #74):** a "left" event type plus names in the payload. Deleting a comment scrubs its text (the case is already fixed by C1).
- **Privacy on the server (#62, #77):**
  - strip EXIF from uploaded images on the server, so every client is covered;
  - delete invite rate-limit rows on account deletion;
  - anonymise names in edit history.
- **Small items:** health check without the DB, 10 s connect timeout without retry, FX back-off and keeping the last good rates.

## Phase 4: offline queue core (`packages/api-client`, shared by web and mobile)

Fixed once in the package, then both apps get a button:

1. **#26, Dismiss:** `dismissWrite(id)` removes a failed write and rolls back its optimistic row. A 409 is not retried automatically. The reason is shown.
2. **#28 (second part), queue owner:** persist the queue owner's user id next to the queue, and keep the queue when the same user signs back in.
3. **#30:** persist every query that has data, even after a failed refetch. A failure reading storage must not delete the queue.
4. **#31:** a shared rule: an error **while there's data** keeps the data and shows a small banner. Only a first-load error shows the full error screen. Done once in the shared query/status helpers, then used by each screen.
5. **#27:** the edit form prefills from the latest queued edit for that expense. Queued edits to the same expense are merged.
6. **#29:**
   - sign-out cancels retrying mutations before clearing;
   - the web queue is keyed per tab or per user, with a storage-event guard;
   - account deletion clears localStorage.
7. **#33, actions that can't be queued** (delete account, sign-out, settings, create group, add friend, join, invite, restore, receipts): run only online. Offline they fail at once with an "You're offline" message, not a silent pause.
8. **#34:** create group uses an idempotency key, like expenses already do.
9. **#32:** an offline first load with no cache shows an "You're offline" empty state instead of an endless skeleton.

## Phase 5: web UI (issues on web only)

#14, #16 (web side), #17, #20, #21, #35, #89–#92, #94–#97, plus the remaining web pages in `raw/web-*.md`:
- landing layer and copy;
- Activity "load more";
- friend page for non-friends;
- dashboard hidden participant;
- discard prompts;
- Safari invite share;
- dark-mode contrast;
- add-friend error text;
- sidebar links.

Each one gets a Playwright or component test where it's testable.

## Phase 6: mobile UI (issues on mobile only)

#13, #15–#19, #22–#25, #48–#53, #55, #78, #88, #91, #93, #98, #99, plus the rest of `raw/m-*.md`:
- new expense saving to an unloaded group;
- split tab wipe;
- resend error;
- double submit;
- Back on the code step;
- invite link with an expired session;
- full-size receipt;
- Home layout;
- delete-account resend;
- toasts above the keyboard;
- TalkBack labels;
- dark spinners.

Tested with mobile unit tests where there's logic, and on the emulator in debug mode with Metro hot reload (no uninstall).

## Phase 7: Play Store, privacy and legal

- **#56:** add Play's app-signing SHA-256 to `assetlinks.json`. You copy it from Play Console → App integrity.
- **#80:** update the privacy policy (Ably, invites, cookies, covers, rate-limit email), the in-app privacy link, and the data-safety doc.
- **#81:**
  - make the camera optional (`required=false`);
  - bring the permission list in line with the docs;
  - report/block users: after launch (D3);
  - add an MIT licence (D4).

## Phase 8: the rest of the medium and low findings

Go through `raw/` one scope at a time. Anything not already covered by phases 1–7 gets fixed or written into the backlog as "won't fix" with a reason. Every raw finding ends up either fixed, merged into another fix, or rejected with a reason. Nothing is silently skipped.

## Phase 9: final check

- Every gate, plus a full e2e run.
- **Re-run the full 84-agent hunt** with the same brief. Success means no critical or high findings, and every remaining finding is new and low.
- Update the backlog rows and the docs' "Last verified" dates.
- Release: deploy the web, then build and ship a new APK.

## Decisions (made 2026-12-23)

- **D1:** Option A. Leave, remove, account deletion and remove-friend are blocked while any pairwise debt exists, plus a fallback so already-stranded debts can still be paid.
- **D3:** report/block users comes **after launch**. Logged in the backlog, and a note goes in the Play Store doc.
- **D4:** **MIT** licence (a `LICENSE` file in the repo root).
- **D5:** **raise the per-expense limit** so it matches groups. Proposed cap: 200 people per group and per expense, enforced in the validator. The import's people cap follows it. Old apps are unaffected because the server only loosens a limit.

## Progress log

- ✅ Phase 0: `591ca25` (baseline).
- ✅ Phase 1 (C1–C3): `ae1f52b` (B-45..B-47).
- ✅ Phase 2 (ledger rules, #2–#4, B9): `a61cfc5` (B-48..B-50).
- ✅ Phase 3a: `2ae0a10` (B-51..B-56): import limits, 200-person cap, deletion races, last member closes the group, NUL input, mail caps, EXIF strip, activities index.
- ✅ Phase 3b: live sync. Moving an expense pings the old group; Ably pings are batched in 100s (B-57).
- ✅ Phase 4 (offline queue core #26–#33): B-58..B-60.
- ✅ #27 queued-edit base (B-61); UI highs #13 #14 #48 #50 #89 #92 (B-62..B-66).
- ✅ Phase 3 leftovers: #59 deadlocks (B-67), #65 (B-68), #63 (B-69), #64 (B-70), #73 (B-71), #84 (B-72), #86 (B-73, B-78), #62 (B-74). #74 was already fixed (comment delete scrubs the feed; test in place).
- ✅ Phase 4 rest: #34 (B-75), #32 (B-76); #90 covered by `held()`; #91 #88 (B-77).
- ✅ Phase 5/6 oranges: #15–#21, #55, #78, #93–#96 (B-79..B-93; B-83 open: browser Back draft).
- ✅ Phase 7: MIT licence, optional camera/wifi features, privacy policy + in-app links, data-safety doc. #56 waits on the Play app-signing SHA-256.
- ✅ Phase 8 (every ⚪): #49–#54 (B-94), #95 #36 #75 (B-95), #35 #38 #39 #76 (B-96), #37 (B-97), #83 #85 (B-98), #24 (B-99), #23 (B-100), #25 (B-101), #79 (B-102), #87 (B-103), #97 (B-104), #98 (B-105), #99 (B-106), #5 (B-107), #6 (B-108), #7 (B-109), #8–#11 (B-110), #70 #71 (B-111), #40 #42 #47 #60 #66 (B-112), #72 (B-113). #1/#12/#22 are C1/C2/D5 (B-45, B-46, B-52).
- ✅ Raw sweep: all 99 issues referenced; the 19 raw findings in files no commit touched fixed (B-114) or kept with a reason (B-115); the 59 high/critical raw titles all map to fixed rows.
- Next: Phase 9 (gates ✅ 55/55 e2e on every batch; re-hunt; deploy web, then APK). Needs from the owner: Play app-signing SHA-256 (#56).
