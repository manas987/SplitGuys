# Backlog: known issues and missing features

> From the 7-agent audit on 2026-12-18. Each row has a stable ID. Area docs link here by ID instead of repeating the issue.
> When you fix one, delete the row (git history keeps it) or mark it ✅ with the commit.
> Severity: 🔴 data loss / wrong money · 🟠 bug · 🟡 UX · ⚪ low / cleanup.

## B: Bugs

| ID | Sev | Issue | Where |
|---|---|---|---|
| B-01 | ✅ | **Fixed** · Double-tap Save creates duplicate expense or payment: `fire()` makes a new uuid per call, button not disabled | `apps/mobile/src/features/expenses/ExpenseFormScreen.tsx` (save), `apps/mobile/src/features/settle/SettleScreen.tsx` |
| B-02 | ✅ | **Fixed** · Web: receipt upload fails after the expense saved → modal stays open → Save again makes a 2nd expense | `apps/web/src/components/AddExpenseModal.tsx` |
| B-03 | ✅ | **Fixed** · Tapping a failed pending row ("Couldn't save") discards it instantly, with no confirm, retry or undo | `apps/web/src/components/ExpenseList.tsx`, `ExpenseRow.tsx`; `apps/mobile/src/features/expenses/ExpenseRow.tsx` |
| B-04 | ✅ | **Fixed** · Queued offline writes wiped by sign-out, 401 then re-login (`qc.clear()`), a `CACHE_VERSION` bump, or the 7-day `maxAge` | `packages/api-client/src/react/offline.ts`, `mutations.ts`; `apps/mobile/src/state/AuthProvider.tsx` |
| B-05 | ✅ | **Fixed** · Online but API unreachable: NetworkError retried forever, not paused, so not persisted; lost if the app is killed | `packages/api-client/src/react/offline.ts` (retry rule, `shouldDehydrateMutation`) |
| B-06 | ✅ | **Fixed** · Settling with a friend records `groupId: null` for a debt that lives in a group, so the group balance stays and an opposite non-group balance appears | `apps/mobile/src/features/settle/SettleScreen.tsx` |
| B-07 | ✅ | **Fixed** · Editing a non-group expense builds people from the friends list, so non-friends on the expense are dropped and the split changes | `apps/mobile/src/features/expenses/usePeople.ts`, `app/expenses/[id]/edit.tsx` |
| B-08 | ✅ | **Fixed** · In edit mode, a change in `peopleKey` (refetch, live sync) rebuilds the form with `newForm`, resetting payer and split | `ExpenseFormScreen.tsx` (people effect) |
| B-09 | ✅ | **Fixed** · Double-submitting a CSV import creates 2 groups with doubled balances (dedupe check outside the tx; upsert overwrites) | `apps/web/src/server/features/Import/importService.ts` |
| B-10 | ✅ | **Fixed** · Group co-members who aren't friends appear on `/balances` but `/friends/:id` and `?friendId=` return 404 | `server/features/Balances/balancesService.ts`, `Friends/friendsService.ts`, `Expenses/expensesService.ts` |
| B-11 | ✅ | **Fixed** · Member removal or account deletion can happen with non-zero balance: races with expense delete/update; debts in soft-deleted groups ignored | `Groups/membersService.ts`, `Expenses/lifecycle.ts`, `Me/deleteAccount.ts`, `shared/ledger.ts` |
| B-12 | ✅ | **Fixed** · Friend removal checks the balance outside its transaction | `Friends/friendsService.ts` |
| B-13 | ✅ | **Fixed** · Soft-deleted expenses still accept edit, comment and receipt; soft-deleted groups accept rename and add-member | `Expenses/expenseWrite.ts` (`requireWritable`), `Groups/groupsService.ts`, `membersService.ts` |
| B-14 | ✅ | **Fixed** · Receipt replace: failure deleting the old blob after commit deletes the NEW blob, so GET returns 500 | `Receipts/receiptsService.ts` |
| B-15 | ✅ | **Fixed** · Android: `keyboardType="numbers-and-punctuation"` is iOS-only, so Android shows QWERTY for amounts | `ExpenseFormScreen.tsx`, `SplitSheet.tsx` |
| B-16 | ✅ | **Fixed** (one payer per expense; new multi-payer input is rejected, old rows keep greedy matching) · Multi-payer debts within one expense matched greedily by userId order, not proportionally | `packages/core/src/balances.ts`, `debts.ts` |
| B-17 | ✅ | **Fixed** · CSV: JPY/KRW "1000.00" rejected as unreadable; impossible dates (2024-02-30) abort the whole import; line numbers off after multi-line cells; slice can split an emoji | `packages/core/src/splitwiseCsv.ts` |
| B-18 | ✅ | **Fixed** · Web Activity filter with no match hides the infinite-scroll sentinel and says "No activity yet" | `apps/web/src/views/ActivityView.tsx` |
| B-19 | ✅ | **Fixed** (open pushes, close goes back; deep-linked close replaces) · Web overlays open and close via `router.push`, so Back reopens closed modals | `apps/web/src/components/Overlays.tsx`, `lib/useQueryParam.ts` |
| B-20 | ✅ | **Fixed** (only read-only queries are retried) · `retryDead` re-runs one-off writes that may already have run | `apps/web/src/server/db/client.ts` |
| B-21 | ✅ | **Fixed** · Concurrent same-id create, or a concurrent receipt upload, returns a raw 500 (23505 not mapped to 409) | `server/features/shared/idempotent.ts`, `Receipts` |
| B-22 | ✅ | **Fixed** · Concurrent expense edits record wrong history (`old` read outside tx, no `FOR UPDATE`) | `Expenses/expensesService.ts` updateExpense |
| B-23 | ✅ | **Fixed** · Non-JSON 200 (captive portal) marks a queued write as permanently failed | `packages/api-client/src/client.ts` |
| B-24 | ✅ | **Fixed** (`applyPending`) · Edits and deletes of a still-pending (offline-added) expense don't show | `packages/api-client/src/react/pending.ts` |
| B-25 | ✅ | **Fixed** (`cachedExpense` lookup) · Pending deletes and comments never show in group/friend pending lists (no groupId or userIds) | `offline.ts` usePendingWrites |
| B-26 | ✅ | **Fixed** · Every live-sync ping invalidates everything, including fx (6h stale) | `packages/api-client/src/react/sync.ts` |
| B-27 | ✅ | **Fixed** · `joinGroup` doesn't invalidate the invite preview; `updateMe` doesn't refresh groups/expenses names | `react/mutations.ts`, `react/queries.ts` |
| B-28 | ✅ | **Fixed** · `parseMoney`: "10.005+0" accepted while "10.005" rejected; trailing space rejected; `Retry-After` date → NaN | `packages/core/src/money.ts`, `api-client/src/client.ts` |
| B-29 | ✅ | **Fixed** · Group delete/restore logs activity and pings even when nothing changed | `Groups/groupsService.ts` |
| B-30 | ✅ | **Fixed** · Account deletion burns the email code before the balance check | `Me/handlers.ts` |
| B-31 | ✅ | **Fixed** · Bearer regex differs between origin check and auth | `security/origin.ts`, `http/auth.ts` |
| B-32 | ✅ | **Fixed** · Realtime pings fire for rolled-back writes (harmless refetch) | `server/features/shared/activity.ts` |
| B-33 | ✅ | **Fixed** (delete needs every balance at zero; any member can then delete) · Any member can soft-delete (or restore) a group with no balance check; its debts vanish from every balance until restored. Intended? | `Groups/groupsService.ts` (`setDeleted`) |
| B-34 | ✅ | **Fixed** · CSV import writes shares with `writeExpense` directly (no `computeShares`; only the DB trigger checks sums) and logs one `group_created`, so members see no per-expense activity | `Import/importService.ts` |
| B-35 | ✅ | **Fixed** · `users.status = 'invited'` has no DB constraint since 0005 dropped `users_check` (nothing ties status to auth state) | `db/migrations/0005_email_first_auth.sql` |
| B-36 | ✅ | **Fixed** · Deleting or editing an expense could create a debt nobody can settle (someone who left or unfriended); now 422 | `Expenses/settleable.ts` |
| B-37 | ✅ | **Fixed** · Restore checked eligibility before locking; now checked under the locks | `Expenses/lifecycle.ts` |
| B-38 | ✅ | **Fixed** · Offline or concurrent edits silently overwrote newer ones; now 409 `STALE_EDIT` via `baseUpdatedAt` | `expensesService.ts`, `api-client/react/offline.ts` |
| B-39 | ✅ | **Fixed** · Any edit of an imported multi-payer expense collapsed it to one payer; now kept while money is untouched | `core/expenseForm.ts` |
| B-40 | ✅ | **Fixed** · Settling could record a stale amount and the server had no overpay cap; now 422 `OVERPAYMENT`, mobile reads the live debt | `paymentsService.ts`, `SettleScreen.tsx` |
| B-41 | ✅ | **Fixed** · Web Settle switched to another debt when the chosen one disappeared | `SettleUpModal.tsx` |
| B-42 | ✅ | **Fixed** · A create re-sent with the same id and changed fields returned the old expense; now 409, clients renew the id | `shared/idempotent.ts` |
| B-43 | ✅ | **Fixed** · The offline queue did not retry a 500 | `api-client/react/offline.ts` |
| B-44 | ✅ | **Fixed** · Invite emails could be used for spam or phishing: per-sender, per-address and app-wide caps; names stripped of links | `mail/invite.ts` |
| B-45 | ✅ | **Fixed** (hunt C1) · An upper-case user id in the path skipped the zero-balance check on remove/leave/remove-friend; path params and body uuids are now lower-cased | `http/route.ts`, `validator/common.ts` |
| B-46 | ✅ | **Fixed** (hunt C2) · Mobile edit: changing who and back kept the other group's form; the form now tracks the key it was built for | `mobile/features/expenses/formForWho.ts` |
| B-47 | ✅ | **Fixed** (hunt C3) · Mobile login loop after an expired session: resent writes went out before the new token was stored and their 401 signed out again | `api-client/client.ts`, `endpoints.ts`, `mobile/state/api.ts` |
| B-48 | ✅ | **Fixed** (hunt #2, #3, B9) · One settleable-debt list (`settleableDebts`) for group page, friend page, payment cap, leave/remove and account deletion: zero-net members still in pairwise debts can't leave, simplified debts can't be paid twice, stranded legacy debts settle on nets, restored payments are capped | `core/balances.ts`, `shared/ledger.ts`, `paymentsService.ts`, `membersService.ts`, `deleteAccount.ts` |
| B-49 | ✅ | **Fixed** (hunt #4) · A zero share counted as taking part in a non-group expense | `Expenses/expensesService.ts` |
| B-50 | ✅ | **Fixed** (hunt) · Web "Settle" on a debt between two other members opened "already settled"; Settle is shown only on my debts | `components/GroupBalances.tsx` |
| B-51 | ✅ | **Fixed** (hunt #67–#69) · Import: "matches exactly" shown while unsupported-currency rows were dropped; >200 people or huge cells hung the parser; a real "Total balance" expense was swallowed; pre-1900 dates; skipped list unbounded; client gave up at 30 s | `core/splitwiseCsv.ts`, `Import/importService.ts`, `api-client/endpoints.ts` |
| B-52 | ✅ | **Fixed** (D5) · Groups, expenses and imports take up to 200 people (`MAX_PEOPLE`); a full group answers 409 `GROUP_FULL` | `core/errors.ts`, `validator`, `shared/access.ts` |
| B-53 | ✅ | **Fixed** (hunt #58, #61) · Add friend/member, join, create group and import could re-link an account being deleted; the last member leaving now closes the group | `shared/access.ts` `lockActiveUsers`, `membersService.ts` |
| B-54 | ✅ | **Fixed** (hunt #82) · NUL or lone surrogates in any JSON body/query field gave a 500; now 400. Index on `activities.expense_id` | `http/route.ts`, migration 0012 |
| B-55 | ✅ | **Fixed** (hunt #44–#46, #57, #62) · App-wide cap on sign-in code mail; failed sends and refusals give quota back; a right code used twice is not a wrong guess; invite cap ignores aliases and stores no email; invite failures never 500 | `EmailAuth/handlers.ts`, `mail/invite.ts` |
| B-56 | ✅ | **Fixed** (hunt #77) · Uploaded receipts and covers kept EXIF GPS/camera data; stripped on the server (JPEG keeps orientation) | `security/stripMeta.ts` |
| B-57 | ✅ | **Fixed** (hunt #41, #43) · Moving an expense out of a group did not ping the old group; pings over 100 users were one oversized batch | `shared/activity.ts`, `realtime/ably.ts` |
| B-58 | ✅ | **Fixed** (hunt #26) · A write the server refused for good (4xx, not 429) stayed locked in the lists with only Retry; it now leaves the lists (the real row shows and opens) and waits in the pending box with its reason and Dismiss | `api-client/react/offline.ts` `isFinalError`, `pending.ts`, `PendingWrites.tsx`, `SyncStatus.tsx` |
| B-59 | ✅ | **Fixed** (hunt #28, #30, #31) · Queued writes record their owner, so the same person signing back in keeps them even without `me`; reads with data are persisted after a failed refetch; a failed refetch/"load more" over data on screen no longer replaces it with an error (except 403/404) | `offline.ts`, `mutations.ts`, `queries.ts` `held` |
| B-60 | ✅ | **Fixed** (hunt #29, #33) · A write retrying after sign-out could go out as the next user; non-queued actions paused offline and ran later (delete account, settings, create group…), now they fail at once; web sign-out/deletion wipe the stored cache, a dead session counts as signed out | `offline.ts`, `mutations.ts` `useNamed`, `AccountView.tsx`, `DeleteAccountDialog.tsx` |
| B-61 | ✅ | **Fixed** (hunt #27) · A second edit made before the first synced opened on the server copy and silently reverted the first; edit forms now open on `useWithQueuedEdit` (my latest queued edit applied) | `api-client/react/pending.ts`, mobile `edit.tsx`, web `AddExpenseModal.tsx` |
| B-62 | ✅ | **Fixed** (hunt #13) · Mobile new expense: picking a group that hadn't loaded kept the old group's people/currency while Save stayed on; Save now waits until the form matches the pick | mobile `ExpenseFormScreen.tsx` |
| B-63 | ✅ | **Fixed** (hunt #14) · Web composer: a friend added via "Add person" while another chip was toggled ended hidden but still charged; toggles are functional; Add can't double-submit | web `ExpenseComposer.tsx`, `ComposerContext.tsx` |
| B-64 | ✅ | **Fixed** (hunt #89) · Landing: the faded ledger layer swallowed clicks on the hero CTA; now `pointer-events-none` | web `landing/ReceiptPile.tsx` |
| B-65 | ✅ | **Fixed** (hunt #92) · Friend page for a co-member/deleted account offered friend-only actions that failed; `GET /friends/:id` adds optional `isFriend`, pages show "Add as friend" instead (old apps ignore it) | `friendsService.ts`, validator `FriendDetail`, web `FriendView.tsx`, mobile `FriendDetailScreen.tsx` |
| B-66 | ✅ | **Fixed** (hunt #48, #50) · Mobile login: a double submit (keyboard + button) lost the session; a failed/limited resend was invisible or locked "Sign in" | mobile `AuthForm.tsx` |
| B-67 | ✅ | **Fixed** (hunt #59) · Account deletion deadlocked (500) with an expense being saved (row lock before the user lock) and with a member removal (rows then user lock, the reverse order); deletion takes the user lock first with `FOR NO KEY UPDATE`, removal uses a try-lock → retryable 409 | `Me/deleteAccount.ts`, `Groups/membersService.ts`, `Me/deleteLocks.test.ts` |
| B-68 | ✅ | **Fixed** (hunt #65) · Settings, cover and add-member could land in a group deleted at the same moment (only the membership row was locked); they now lock the group row (`requireMember(…, "group")`), wait for the delete and 404. Moving an expense in is still covered by delete's ledger check (accepted: a zero-net expense can move in at the same instant) | `shared/access.ts`, `groupsService.ts`, `coverService.ts`, `membersService.ts` |
| B-69 | ✅ | **Fixed** (hunt #63) · A restored group listed deleted accounts as members, so web and mobile preselected them and every new expense failed; group detail now leaves them out of `members` (works for old APKs too) | `Groups/groupView.ts` |
| B-70 | ✅ | **Fixed** (hunt #64) · Deleted expenses/groups offered writes that always fail. Web drawer and mobile detail go read-only when the expense is deleted or its group is gone (no comment box, receipt upload, edit; a note says why); delete/restore/undo failures toast the reason; mobile settings of a deleted group show only members + Restore (with its error) | web `ExpenseDrawer.tsx`, `Comments.tsx`, `ReceiptPanel.tsx`; mobile `ExpenseDetailScreen.tsx`, `GroupSettingsScreen.tsx` |
| B-71 | ✅ | **Fixed** (hunt #73) · Activity read "You removed you" / "removed someone" for leaving and "X added <your name> as a friend"; core now says "left" and "added you", member add/remove payloads carry `memberName` (scrubbed on account deletion), web dashboard resolves names, mobile "1 member" | core `activity.ts`, `membersService.ts`, `deleteAccount.ts`, web `DashboardRail.tsx`, mobile `GroupsScreen.tsx` |
| B-72 | ✅ | **Fixed** (hunt #84) · Public health check ran a DB query per request; it no longer touches the DB. A DB connect timeout was retried (20 s instead of 10 s) | `Health/handlers.ts`, `db/client.ts` `isDead` |
| B-73 | ✅ | **Fixed** (hunt #86, server) · A "success" FX reply with no usable rates replaced the last good copy for 12 h; now treated as a failed refresh. UI parts (stale-rate label, mobile partial total) in Phase 5/6 | `Fx/fx.ts` |
| B-74 | ✅ | **Fixed** (hunt #62, server part) · After account deletion the real name stayed in edit-history notes and the address hash in the invite caps; deletion now rewrites the name in system notes of every expense the user was on, and drops their invite rate-limit rows. EXIF strip done in B-55 | `Me/deleteAccount.ts` |
| B-75 | ✅ | **Fixed** (hunt #34) · Retrying a create group after a lost response made a second group; `POST /groups` takes an optional client `id` (replay → same group, someone else's → 409 `ID_TAKEN`), web/mobile send one per form body | validator `CreateGroup`, `groupsService.ts`, `NewGroupDialog.tsx`, `NewGroupScreen.tsx` |
| B-76 | ✅ | **Fixed** (hunt #32, #24 in part) · Offline with nothing cached showed endless skeletons/spinners; `held()` reports a `NetworkError` for a paused first load, so every screen shows its error state with Retry (clears when back online); web `useXMaybe` and mobile `usePeople` use it too | `api-client/react/queries.ts`, web `lib/queries.ts`, mobile `usePeople.ts` |
| B-77 | ✅ | **Fixed** (hunt #91, #88) · Mobile Home: a long list crushed the other section (each now keeps up to 3 rows and scrolls inside its card); several unconvertible currencies pushed the lists off screen (one compact line each); net 0 with debts both ways reads "even overall" | mobile `HomeSection.tsx`, `HomeHero.tsx` |
| B-78 | ✅ | **Fixed** (hunt #86, UI) · Mobile Spending showed a partial total while rates loaded; web waited forever offline (`isLoading`, not `isPending`); "today's rates" was claimed for rates of any age, now "rates from <date>" past 2 days | core `fx.ts` `ratesLabel`, `SpendingView.tsx`, `SpendingScreen.tsx`, `BalanceHero.tsx`, `HomeHero.tsx` |
| B-79 | ✅ | **Fixed** (hunt #17) · Tapping the already-selected split tab wiped every typed value; mobile `Segmented` and web split tabs ignore a re-tap | mobile `ui/Segmented.tsx`, web `SplitEditor.tsx` |
| B-80 | ✅ | **Fixed** (hunt #15, #16, #18 low) · Members who joined while the form was open showed but their values were ignored (core `withPeople`, applied on both apps); web edit hid a member who left yet changed their share, so Save failed (now listed as "(left)" and kept); re-ticking someone dropped an imported expense's payers (`moneyKey` order-insensitive) | core `expenseForm.ts`, web `ExpenseComposer.tsx`, `AddExpenseModal.tsx`, mobile `ExpenseFormScreen.tsx` |
| B-81 | ✅ | **Fixed** (hunt #19) · Mobile edit opened on a stale cached copy kept it after the refetch, so Save 409'd; an untouched form now rebuilds on a newer `updatedAt` (a touched one is kept; the 409 explains) | mobile `formForWho.ts`, `ExpenseFormScreen.tsx` |
| B-82 | ✅ | **Fixed** (hunt #21, part) · "Discard? What you typed will be lost" during or after a save: mobile no longer asks once saving; web says "saved, receipt not attached" / "still saving" instead | mobile `ExpenseFormScreen.tsx`, web `AddExpenseModal.tsx` |
| B-83 | open | (hunt #21, rest) · Web browser/Android Back closes a half-typed expense without asking. Needs a sessionStorage draft (intercepting popstate in the app router remounts the modal) | web `Overlays.tsx`, `AddExpenseModal.tsx` |
| B-84 | ✅ | **Fixed** (hunt #96) · Web group settings Save sent every field (reverting another member's change), the error banner never cleared, a generic "Settle up first" hid the real reason; mobile late rename discarded newer typing. Accepted: the invite card may share a link someone else reset since it was shown (re-fetching in the click breaks Safari's share sheet; the stale link 404s with "invite not found") | web `GroupSettingsView.tsx`, mobile `GroupSettingsScreen.tsx` |
| B-85 | ✅ | **Fixed** (hunt #94) · Restoring a non-group expense could bring back a debt between two others who are no longer friends (restore now runs the pairwise check delete uses → 422); Activity Restore failures said only "try again" (now the server's reason); mobile: a second restore dropped the first's toast | `Expenses/lifecycle.ts`, web `ActivityView.tsx`, mobile `ActivityScreen.tsx` |
| B-86 | ✅ | **Fixed** (hunt #55, mobile) · An invite opened when the session had expired was forgotten (the join screen now re-remembers it when it closes signed out); every preview error read "this link doesn't work" (only 404 does now; others offer Try again). Already in place: the code is consumed when the join screen opens (no reopen/double open). Accepted: the remembered link lives in memory only (an app kill before sign-in drops it; the link can be tapped again) | mobile `JoinScreen.tsx` |
| B-87 | ✅ | **Fixed** (hunt #93) · Mobile delete-account: no "send a new code" button though the text said so; going back mid-delete skipped the sign-out (mutate callbacks dropped); delete could be pressed twice; a lost response then 401 signed out but kept the deleted account's cache | mobile `DeleteAccountScreen.tsx` |
| B-88 | ✅ | **Fixed** (hunt #20) · Web composer: a picked receipt couldn't be removed, and in edit it silently replaced the old one (now Remove + "Replace the receipt" label). Duplicate-on-failed-upload and the discard prompt were fixed earlier (B-82, `mine`) | web `ExpenseComposer.tsx`, `AddExpenseModal.tsx` |
| B-89 | ✅ | **Fixed** (hunt #78) · Mobile receipts were cropped to a strip with no full-size view and no loading state, and stayed cached on disk after sign-out; now whole (`contain`), tap for full screen, placeholder while loading, memory-only cache cleared on sign-out | mobile `ReceiptImage.tsx`, `AuthImage.tsx`, `AuthProvider.tsx` |
| B-90 | ✅ | **Fixed** (hunt #80) · Privacy policy missed Ably, invitations to non-users, cookies/storage, covers, EXIF stripping and the invite-limit hash; the data-safety doc wrongly said deletion removes receipts; no privacy link in the apps (now in Account on web and mobile) | web `PrivacyView.tsx`, `AccountView.tsx`, mobile `AccountScreen.tsx`, `docs/ops/play-store.md` |
| B-91 | ✅ | **Fixed** (hunt #81) · Camera/Wi-Fi were implied required hardware on Play (now `uses-feature required=false`); release doc permission list missed ACCESS_WIFI_STATE; no licence (MIT `LICENSE`, D4) | `apps/mobile/app.config.ts`, `docs/ops/release-android.md`, `LICENSE` |
| B-92 | open | (hunt #81, D3) · Report/block users: after launch. Content is visible only to people you share a group/expense with | `docs/ops/play-store.md` |
| B-93 | open | (hunt #56) · `assetlinks.json` lacks Play's app-signing SHA-256, so App Links fail for Play installs. Needs the fingerprint from Play Console → App integrity | `apps/web/public/.well-known/assetlinks.json` |
| B-94 | ✅ | **Fixed** (hunt #49–#54) · Sign-in: editing the email while a code was sending attached the code to the new address (the code step keeps the address it went to); a resend during sign-in dropped it; web gave no feedback for a resend; a pasted "123 456" lost digits (`maxLength` cut before filtering); waits read "1440 minutes"/"1 minutes" (core `waitText`); Android Back on the code step left the app; invisible-only names were accepted (validator `Name`); `/signup` and a signed-in `/login?next=` dropped the target | web `AuthForm.tsx`, `DeleteAccountDialog.tsx`, `signup/page.tsx`, `proxy.ts`; mobile `AuthForm.tsx`, `DeleteAccountScreen.tsx`, `dates.ts`; core `dates.ts`; validator `common.ts` |
| B-95 | ✅ | **Fixed** (hunt #95, #36, #75) · Comments: text typed while one was sending got erased, Enter twice posted twice, the feed excerpt cut emoji in half, the web delete button wasn't keyboard-reachable (`invisible`); mobile refused comments offline though they queue; load errors read "No comments yet" / "Nothing yet" | web `Comments.tsx`, `DashboardRail.tsx`; mobile `Comments.tsx`; core `activity.ts` |
| B-96 | ✅ | **Fixed** (hunt #35, #38, #39, #76) · Searching hid changes still waiting to sync (`searchPending` matches them locally; the dashboard already shows the pending box); the offline fallback served the dashboard under other URLs (now a redirect) and old chunks were never evicted (newest 200 kept); one proxy 503/403 on the Ably token turned live sync off for good (only REALTIME_OFF/401 stop it); mobile Activity filter offline re-fetched about once a second | api-client `pending.ts`, `sync.ts`; web `ExpenseList.tsx`, `public/sw.js`; mobile `AllExpensesScreen.tsx`, `ActivityScreen.tsx` |
| B-97 | ✅ | **Fixed** (hunt #37) · A response whose body dropped mid-way threw a plain error (not `NetworkError`, so queued writes didn't wait and retry), and the timeout stopped at the headers, so a stalled body hung forever; the client's timeout now covers the body | api-client `client.ts` |
| B-98 | ✅ | **Fixed** (hunt #83, #85) · "Load more" skipped rows when the cursor expense's date was edited between pages (the boundary date now comes from the cursor); two removals of the same friend at once logged "friend removed" twice | `expensesService.ts`, `friendsService.ts` |
| B-99 | ✅ | **Fixed** (hunt #24) · Add expense, edit and Settle up spun forever (or said "all settled up") when the group, friends or balances couldn't load (offline and uncached, or a 404/500): they now show the error with Try again | mobile `usePeople.ts`, `ExpenseFormScreen.tsx`, `SettleScreen.tsx`; web `SettleUpModal.tsx`, `AddExpenseModal.tsx` |
| B-100 | ✅ | **Fixed** (hunt #23) · A non-group split that left me out, or had only me with a share, passed the form, closed as "added", then failed 422 in the queue (core `buildExpenseInput(form, me)` now applies the server's rule); a comma in a percent field became thousands for JPY/KWD ("3,5%" → 35%) | core `expenseForm.ts`; web `ExpenseComposer.tsx`, `SplitEditor.tsx`; mobile `ExpenseFormScreen.tsx`, `SplitSheet.tsx` |
| B-101 | ✅ | **Fixed** (hunt #25) · Mobile: after a cold-start deep link to /add, Save left the form stuck (now Home when there's no back); a double tap on "+" stacked two forms (`navigate`); Delete could fire twice; a signed-in cold start from a join link opened it twice; "Add a friend"/"Create group" from the form now return to it (the new friend/group isn't pre-selected yet: one tap); stale Add-friend error cleared on edit; name maxLengths. Web: "N" on a group/friend page opens the expense for it, and "n" in an open select no longer opens the form | mobile `ExpenseFormScreen.tsx`, `SettleScreen.tsx`, `TabBar.tsx`, `ExpenseDetailScreen.tsx`, `_layout.tsx`, `WhoField.tsx`, `AddFriendScreen.tsx`, `NewGroupScreen.tsx`, `ui/Header.tsx`; web `Overlays.tsx`, `AppShell.tsx` |
| B-102 | ✅ | **Fixed** (hunt #79) · A receipt/cover upload whose COMMIT landed but whose reply was lost deleted the file the row now points at (`dropUnused` checks first; unsure → keep an orphan); storage read failures returned 404 without a log (now logged, still 404) | `storage.ts`, `receiptsService.ts`, `coverService.ts` |

## U: UX and UI

| ID | Sev | Issue | Where |
|---|---|---|---|
| U-01 | ✅ | **Fixed** · Web on phones: bottom nav has no Friends or All expenses, so you can't add a friend once you have one | `apps/web/src/components/MobileNav.tsx`, `nav.ts` |
| U-02 | ✅ | **Fixed** · Web Add expense: Esc, overlay click, swipe or Cancel discards a half-filled form with no prompt | `AddExpenseModal.tsx`, `components/ui/dialog.tsx` |
| U-03 | ✅ | **Fixed** (partial payments allowed, capped at what's owed; "₹X still owed after this"; no advances, by choice) · Settle up only offers computed debts; no from/to choice, partial or advance payment; dead-ends when settled | `apps/web/src/components/SettleUpModal.tsx`, mobile `SettleScreen.tsx` |
| U-04 | ✅ | **Fixed** · Mobile: people on an expense can't be changed in edit mode (Splitwise allows it) | `ExpenseFormScreen.tsx` |
| U-05 | ✅ | **Fixed** · Mobile: receipt upload failure after save is silent; a picked receipt can't be removed | `ExpenseFormScreen.tsx` |
| U-06 | ✅ | **Fixed** (visible on touch, confirm, error toasts) · Web comments: delete button hover-only (touch can't delete); no confirm, undo or error toasts | `apps/web/src/components/Comments.tsx` |
| U-07 | ✅ | **Fixed** (banner + Restore; actions hidden) · Web deleted group still shows Add expense / Settle up, with no restore banner | `apps/web/src/views/GroupView.tsx` |
| U-08 | ✅ | **Fixed** · Reasons only in `title` tooltips (invisible on touch): disabled Remove member, failed row | `GroupSettingsView.tsx`, `ExpenseRow.tsx` |
| U-09 | ✅ | **Fixed** · Undo toast 4s and replaced by the next toast; receipt remove without confirm | `lib/toast.ts`, `ExpenseDrawer.tsx`, `ReceiptPanel.tsx`, mobile `ExpenseDetailScreen.tsx` |
| U-10 | ✅ | **Fixed** (`state/theme.ts`, AsyncStorage) · Mobile theme choice not persisted | `apps/mobile/src/features/account/AccountScreen.tsx` |
| U-11 | ✅ | **Fixed** · Mobile Activity: Restore shown on already-restored expenses, with no pending or toast | `apps/mobile/src/features/activity/ActivityScreen.tsx` |
| U-12 | ✅ | **Fixed** · Mobile: GroupSettings error shows an endless skeleton; edit route has no Screen/close/error while loading; Join treats offline as "link doesn't work" | `GroupSettingsScreen.tsx`, `app/expenses/[id]/edit.tsx`, `JoinScreen.tsx` |
| U-13 | ✅ | **Fixed** (`router.dismissTo`) · After leave/delete group, `router.replace` may leave the dead group under the stack | `GroupSettingsScreen.tsx` |
| U-14 | ✅ | **Fixed** (Alert → Open settings) · Camera permission denied: nothing happens | `apps/mobile/src/features/expenses/receipt.ts` |
| U-15 | ✅ | **Fixed** · `?new=1` / `?invite=1` stay in the URL, so a refresh reopens the dialog | `GroupsView.tsx`, `FriendsView.tsx` |
| U-16 | ✅ | **Fixed** · Date formats mix en-GB, en-US and the browser locale | `apps/web/src/lib/format.ts` and others |
| U-17 | ✅ | **Fixed** · A11y: placeholder-only inputs in AddMemberForm; Segmented uses tablist; date-picker aria-labels are raw ISO; comment long-press delete has no a11y action; WhoField chips and SplitSheet checkbox under 44px | various |
| U-18 | ✅ | **Fixed** (Activity margin checked: −16 + 16 row padding already lines up at 20, left as is) · Dark mode: swipe trash icon `#fff` on light red; ActivityScreen margin -16 vs 20 padding; `+N` avatar chip fixed size; long names overflow in SettleUpModal | various |
| U-19 | ✅ | **Fixed** · Mobile lists are ScrollView + map (no virtualization) on Home/Friends/Groups | mobile screens |
| U-20 | ✅ | **Fixed** (no one sees other people's emails; add friend by userId) · Emails of all members visible to anyone who joins by link (`PUBLIC_COLS` includes email) | `server/features/shared/users.ts` |

## F: Missing features (value ÷ effort order)

| ID | Effort | Feature |
|---|---|---|
| F-01 | S | ✅ **Done** (simplify toggle was already in `GroupBalances`) · Mobile: simplify-debts toggle, edit group type and currency, currency at group create (backend exists) |
| F-02 | S | Export CSV (per group and all data) |
| F-03 | S/M | Remind / nudge a friend (email first, push later) |
| F-04 | S/M | UPI pay deep links plus a saved UPI ID |
| F-05 | M | ✅ **Done** (`?q=` ILIKE over description + details; web All expenses + mobile All expenses) · Search expenses |
| F-06 | M | Push notifications (`expo-notifications`). **Deferred** (2026-12-19): needs a Firebase + EAS project first. Decided: Expo push service; notify on every activity that involves me except my own; global switch + per-group mute |
| F-07 | S | ✅ **Done** (friend search already existed) · Mobile parity: All expenses screen, activity filters, friend search |
| F-08 | S | ✅ **Done** (expenses only, ≈ in the group currency) · Group totals (total spent, your share) on the group screen |
| F-09 | M | Default split per group |
| F-10 | M | Settle in another currency / convert group balances |
| F-11 | M/L | Recurring expenses |
| F-12 | L | Itemized bill split; receipt OCR |
| F-13 | S | Group cover photo ✅ **done** (0010, any member; web + mobile). Still open: biometric lock; multiple attachments |
| F-14 | S/M | Splitwise CSV import in the mobile app ✅ **done** 2026-12-22 (`ImportScreen`, `expo-document-picker`; shared `core/importPicks.ts`) |

## C: Code quality and duplication

| ID | Issue |
|---|---|
| C-01 | ✅ **Fixed** · Drifted twins: web `lib/splitForm.ts` + `composer.ts` vs mobile `features/expenses/splitForm.ts` + `formState.ts` disagree on blank entries, percent parsing ("33."), edit display, error wording, multi-payer filtering, edits without `splitInput`; web uses `Number()` on money. Move to `packages/core/src/expenseForm.ts` |
| C-02 | ✅ **Fixed** (`sanitizeAmountInput` in core `settle.ts`, used by amount, split and settle inputs) · Amount sanitizer: web `amountTyped` strips commas, mobile `sanitizeAmount` turns them into dots; settle and split inputs unsanitized. One `sanitizeAmountInput` in core |
| C-03 | ✅ **Fixed** · 🟡 Activity text and effect wording differ (web `lib/format.ts` vs mobile `features/format.ts`). Move to core |
| C-04 | ✅ **Fixed** · 🟡 Dates: relativeTime, dayLabel (web shifts date-only strings in UTC−), monthGrid, todayIso duplicated. Add `core/dates.ts` |
| C-05 | ✅ **Fixed** · 🟡 Avatar initials and tint differ (MJ vs MW, different hash and palette); `userMeta` deleted wording; ExpenseRow "no balance" vs "not involved", "paid you" |
| C-06 | ✅ **Fixed** · ⚪ Pure duplicates: `categoryLabel`, balance tone and words, `nonZero`, settle option builders (web inline vs mobile `settle.ts`), receipt limits, UUID regex x3, friend-ids SQL x3 |
| C-07 | ✅ **Fixed** · ⚪ Dead exports: `SPLIT_MODES`, `Textarea`, `BalanceAmount`, `rateLimit.bump`, `sumIn`, duplicate `expenseDebts`/`simplifyDebts`; select.tsx duplicates field styles |
| C-08 | ✅ **Fixed** · ⚪ `GroupInvite` comment says `POST/PUT /groups/:id/invite`; the route is `POST` + `PATCH` |

## T: Tests and tooling

| ID | Issue |
|---|---|
| T-01 | ✅ **Fixed** · No CI. Add GitHub Actions with Postgres: install, check-size, check-types, turbo test |
| T-02 | ✅ **Fixed** (oxlint at the root, `.oxlintrc.json`, in CI; eslint removed) · Lint broken: typescript-eslint doesn't support TS 7 (mobile); web has no lint script |
| T-03 | ✅ **Fixed** (`e2e/journeys.e2e.ts`; also found and fixed: typing in Add expense crashed the modal, overlays did a server round trip so closing one offline loaded an error page (sidebar Add too), closing a deep-linked drawer after Back/Back left the app, a deleted account landed on /login, `groups.e2e` matched hidden emails) · Missing e2e: join by invite link; offline queue (setOffline → add → reload → online); friend → split → settle journey; real CSV upload |
| T-04 | ✅ **Fixed** (fixtures `waitForLockWaiters` throws if the race never happened; B-22 history-note test no longer assumes commit order) · Race tests can pass without hitting the race (`groupsService.test.ts` sleep, `eligibilityRace.test.ts` loop) |
| T-05 | ✅ **Fixed** (fake timers; grep tests deleted, web import link already in `import.e2e.ts`) · Timing-flaky unit tests (`sync.test.ts`, `toast.test.ts`); source-grep tests (`importPrompt.test.ts` x2) |
| T-06 | ✅ **Fixed** (pinned; `test` also depends on own `check-types`, which caught a type error in `toasts.test.ts`) · Unpinned `@types/bun: latest`; persist-client ranges; turbo `test` should depend on own `check-types` |
| T-07 | ✅ **Fixed** · Privacy page placeholder contact (blocks the Play listing) |
| T-08 | ✅ **Fixed** except CSP (skipped by choice): per-user caps on create/edit, queued writes wait out 429, spending paged (500/page, client fetches all) · CSP `unsafe-inline`; no rate limits on create endpoints; spending endpoint unpaged |

## A: Full audit, 2026-12-22 (14 read-only reviewers; everything below fixed in one change)

| ID | Area | Fixed |
|---|---|---|
| A-01 | Dev safety | `db:seed` refuses production, Blob tokens and non-local hosts (`SEED_ALLOW_REMOTE=<host>` to override) and also deletes cover files; test preload refuses `TEST_DATABASE_URL = DATABASE_URL` and blanks the unpooled URL, Blob, Resend and Ably keys; Playwright does the same; `forbidOnly` in CI; migrations set `lock_timeout` and are expand-only |
| A-02 | Money race | Payments now take `lockUsers` (`lockEligible`), so they can't slip past remove-friend, delete-group or delete-account balance checks; same id sent twice in parallel → one payment; id used by an expense → 409 `ID_TAKEN` |
| A-03 | Data | Deleted users can't be put on new expenses (restored group); groups left empty by a deleted account are soft-deleted; deleting a comment scrubs its text from the activity; expense delete re-checks access inside the tx; restoring a live expense is a no-op |
| A-04 | Robustness | 3 MB JSON cap (413); request zod errors → 400 and other ZodErrors → 500; `withTx` always releases; DB connect timeout; FX dedupe + bad-rate filter + retry backoff; Ably/Resend fetch timeouts; malformed Ably key turns realtime off instead of 500s; uploads check access before reading the body; 4 MB receipt/cover cap (Vercel's 4.5 MB body limit); `WRITE_LIMIT` on deletes, restores and PATCHes |
| A-05 | Auth | Email code is consumed atomically (two parallel verifies can't both sign in); wrong guesses still count; expired codes swept; same-user re-login resends writes that failed with 401 |
| A-06 | Perf | `expenses_group_page_idx` (0011) matches the list's sort; friends + balances load the ledger once; expense "list all" as a UNION; system notes in one insert, capped at 1000 chars |
| A-07 | Core/validator | CSV: bad dates, too-large amounts, unclosed quotes; `-` only on plain numbers; commas in 0/3-decimal currencies; FX guards; `calc` input cap; invalid dates render ""; initials by code point; names reject control/bidi characters; blank notes → none |
| A-08 | api-client | Request timeout (30 s, ×4 uploads) → `NetworkError`; queued writes keep `gcTime: Infinity` and retry 5xx/429 sensibly; error messages persist; `after()` no longer blocks success |
| A-09 | Web UI | Settle up: picked by key (not index), one payment id per dialog (no double payment), URL preset never carries an amount; sign-out only leaves on success; deleted group settings show only Restore; shell shows an error (not a skeleton forever) when `me` fails; spending waits for currency/rates and "≈" only when converted; delete-account resend + 5xx message; join link retry on network errors; edit modal refuses payments/missing expenses; shares mode keeps defaults on group/friend change; invite reset confirms; pending buttons disabled; "Bob paid you"; load-more stops after a failed page; a11y labels |
| A-10 | Mobile | Sign out works offline; login lock and resend errors; activity/group list stop looping on a failed page; input max lengths; ex-members block saving an edit; group pick applies its currency; photos resized to 2000 px JPEG (`expo-image-manipulator`); late successes don't pop another screen; cached data over errors; deleted group hides writes; unknown group type; simplify error; chart/date sheet state; sign-out deletes the stored cache |
| A-11 | CI/tests | e2e job (Playwright, production build) with traces on failure; `permissions: contents: read`; concurrency; `react-hooks/rules-of-hooks` on; balances e2e waits for the panel; landing scroll test samples the first moved frame |
| A-12 | Docs | Groups (delete needs settled, lock order), Me, EmailAuth (single-use), Payments, Comments, Expenses (`canSeeUser`), core spending/payerText, security (413/WRITE_LIMIT), dev-and-testing (playwright install) |

Left as is by decision: add-by-email auto-befriends (no invite email change); invite link kept when a member is removed. Skipped as churn: moving `authzKit`, the duplicate receipt mime list, `groupByMonth`/`dateChipLabel` twins.
