# SplitGuys v3: research and roadmap

> Research done on 2026-12-22 from four sources: the backlog and docs, a code review (read-only), a check of what exists on web vs mobile, and competitor research on the web. This is a plan. Nothing in it is built yet. Code bugs marked "verified" were confirmed by reading the code. The rest are high-confidence findings from the review that have not been reproduced. Reproduce each with a failing test first (TDD).

## 0. Where we stand
- The backlog (`docs/audits/backlog.md`) has no open B, U, C or T rows. Still open: F-02 export, F-03 remind, F-04 UPI, F-06 push, F-09 default split, F-10 currency conversion, F-11 recurring, F-12 itemized/OCR, and the rest of F-13 (biometric lock, more than one attachment).
- Web and mobile have almost the same features. The one real gap is that mobile Splitwise import only links to the web.
- The edge over Splitwise: no daily expense limit, no ads, open source, and multi-currency, charts and search for free. Splitwise free allows 3-4 expenses a day with ads, and its Pro tier is about $40-60 a year.
- Missing everywhere: notifications, reminders, export, recurring expenses, UPI, OCR, crash reporting, update prompt, iOS.

## 1. Bugs to fix first (v3.0, small server and UI guards)
| # | Bug | Where | Fix | Confidence |
|---|---|---|---|---|
| B1 | Deleting or editing an expense can create a debt nobody can settle. A member who settled and left, or a deleted user, owes again and can't pay. This can also block deleting the group or the account | `server/features/Expenses/lifecycle.ts` (`deleteExpense` has no eligibility check), update path in `expensesService.ts` | Refuse the delete or edit (422) when a current share holder is no longer eligible | **verified** |
| B2 | Restore checks eligibility and only then locks, so a group delete, friend removal or account deletion in between still gets restored over | `lifecycle.ts` `restoreExpense` | Use `lockEligible` (check under the lock) | **verified** |
| B3 | Offline or concurrent edits overwrite newer edits without warning (full replace, no version check) | `updateExpense`, `api-client/react/offline.ts` replay | Send `updatedAt`, return 409, show "changed by someone else" | high |
| B4 | Editing an imported multi-payer expense, even just its description, collapses it to one payer and moves money | `packages/core/src/expenseForm.ts:221-229` | Keep the original payers when unchanged, or block editing with a clear note | high |
| B5 | Mobile Settle keeps a snapshot of the debt, and the server has no overpay cap. Someone else settles first, and you still record the old amount | `apps/mobile/src/features/settle/SettleScreen.tsx`, payments service | Re-read the live debt and add a server-side overpay check | high |
| B6 | Web Settle quietly switches to `options[0]` when the chosen debt disappears, and keeps the typed amount | `apps/web/src/components/SettleUpModal.tsx` | Clear the form and show "that debt is settled" | medium |
| B7 | Idempotent retry: you change a field and re-save with the same id, the old expense comes back, and the screen says "Added" | `server/features/shared/idempotent.ts` | Compare a payload hash and return 409 on mismatch, or make a new draft id after an edit | medium |
| B8 | The offline queue doesn't retry a 500 (e.g. a DB connection timeout) | `offline.ts` | Retry 500 with backoff a few times | medium |
| B9 | Friend balances don't match a simplified group after paying the suggested debts | `packages/core/src/balances.ts` `friendBalances` | **Needs a product decision**: per-pair simplified view, or route suggested payments through original pairs | high |

Security and abuse (v3.0 to 3.1):
- Anyone can add any email as a friend and give them debts. Fix: accept/decline for new friends, plus block.
- Invite emails carry an inviter or group name chosen by the sender, which can be abused for phishing. Fix: sanitise or cap them, and add a global send cap.
- Someone can lock another person out of sign-in with failed code guesses. Fix: rate limit per IP + email, not per email only.
- Sessions last a fixed 30 days. Add sliding renewal and "sign out everywhere".
- Invite links never expire. Add optional expiry.
- The web CSP still allows `unsafe-inline` (T-08). Use nonces through `proxy.ts`.

Lint: 7 warnings (set-state-in-effect ×3, Date.now in render ×2, ref read in render, component created during render). Tidy these as part of the work above.

## 2. Quick wins (v3.0, about days each)
| Feature | Why | Effort |
|---|---|---|
| **UPI settle** (F-04): saved UPI ID, `upi://pay` link, QR and copy-ID fallback, "mark as paid" after | The biggest India win, though Indian rivals already have it. Test P2P links on real GPay/PhonePe first: personal links are sometimes refused | S/M |
| **Export CSV + JSON** (F-02): per group and everything | "Your data is yours". Also covers data-export (GDPR) requests. Splitwise only offers JSON on Pro, and Tricount removed export | S |
| **Remind a friend** (F-03): share sheet with the amount and a UPI link | No new infrastructure. Email reminders later | S |
| **Default split per group** (F-09) | Couples and uneven rent | S/M |
| **Crash reporting** (Sentry, web + mobile) | We have no visibility into errors in the wild | S |
| **Update prompt / minimum version** (`/health` returns minVersion) | Lets an API change force old apps to update | S |
| **Biometric lock** (F-13) | Cheap privacy win. `USE_BIOMETRIC` is blocked today and would need unblocking | S |
| ~~**Mobile Splitwise import**~~ ✅ done 2026-12-22 (F-14) | In-app file picker, preview, people matching | S/M |
| **Trust**: visible edit history and an optional lock (only the creator or payer can edit) | Splitwise users complain about silent edits | S/M |
| **Edit a payment** (spec says MVP, UI hides it) | Today you have to delete and re-record | S |

## 3. Big features (v3.1+)
| Feature | Notes | Effort |
|---|---|---|
| **Push notifications** (F-06) | Already designed: Expo push, fed by the `activities` table; global switch and per-group mute. Needs a Firebase + EAS project. Add read/unread state and a notification inbox | M |
| **Recurring expenses** (F-11) | Rent, wifi, subscriptions; a Vercel cron once a day | M |
| **Itemized split** (F-12, manual first) | Assign items to people, share tax and tip proportionally | M |
| **Receipt OCR** filling in the itemized screen | On-device ML Kit: free and private. A cloud LLM is more accurate but costs money | M |
| **Settle in another currency / convert balances** (F-10) | Splitwise charges for this | M |
| **Guest members** (join or add without an account, claim later) | The top source of friction, and what Splid, Kittysplit and Spliit sell on. Has auth and abuse implications | L |
| **Trip summary** shareable as an image or PDF | Totals, each person's share, who pays whom | S/M |
| **Android quick-add shortcut**, then a home-screen widget | | S → M |
| **Email notifications / weekly summary** with per-type toggles | Uses the existing Resend mailer | M |
| **iOS** | First check how well the web app works when installed on an iPhone (cheap); a native build later (L) | S/M → L |
| **Self-host in one command** (docker compose) + a public "no limits, no ads" pledge | Needed to compete with SplitPro and Spliit among open-source users | M |
| More: profile photo, change email, archive settled groups, multiple attachments, group budgets, natural-language entry, i18n (Hindi) | | various |

Skip: bank or SMS import (Play limits the SMS permission) and virtual cards (regulated).

## 4. Tech debt (do when touching the area)
- Expense search is an `ILIKE` scan → `pg_trgm` index.
- `groupsService` and `/balances` run queries for each group → batch them. Friends and balances load the whole ledger on every request.
- Import runs queries for each row and can hit the function timeout on big files → batch.
- Expired sessions and email codes are only cleaned up lazily → cron, plus an index on `expires_at`.
- No live update after deleting a comment, changing a receipt or editing a profile.
- Design tokens are copied in web CSS and the mobile theme → share them in one package.
- Bottom sheets have no drag or detents → `@gorhom/bottom-sheet`.
- Mobile has no tests for the expense-form or settle screens. No tests for B1, B3 or B9.

## 5. Release chores (Play Store)
- `docs/ops/play-store.md`: the contact email TODO (`:41`) and the reviewer login decision (`:65`), since sign-in is by emailed code.
- A personal account needs a closed test with at least 12 testers for 14 days.
- New screenshots after the 12-22 redesign.

## 6. Out-of-date docs
- `design-system.md`:
  - It still describes the glass nav with labels and the Friends/Groups toggle on Home.
  - It names packages the app doesn't use: `packages/tokens`, `@gorhom/bottom-sheet`, `expo-blur`.
  - It says invite emails don't exist; they do.
- "Known issues" lists still cite fixed IDs:
  - F-01, F-05, F-07 and F-08 in `Groups.md`, `Friends.md`, `web/routes.md` and the mobile docs.
  - U-03 in `Payments.md`.
- `spec.md` MVP exclusions and `splitwise-features.md` (password sign-up) are out of date.
- `docs/README.md` and `mobile/README.md` were last verified on 12-19.

## 7. Suggested order
1. **v3.0, "trust and India"**:
   - Fix B1 to B8, plus the friend-consent and invite-email fixes.
   - UPI settle, export, remind, default split, Sentry, update prompt, edit payment.
2. **v3.1, "stay in the loop"**: push notifications and the inbox, recurring expenses, email summaries.
3. **v3.2, "scan it"**: itemized split, then OCR, trip summary, settle in another currency.
4. **Later**: guest members, iOS, self-hosting, widgets.
