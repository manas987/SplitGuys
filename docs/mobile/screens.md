# Mobile screens

> Every expo-router route in `apps/mobile/src/app` → the screen in `src/features` → what it does. Last verified against code: 2026-12-22.

## Files
| Path | Role |
|---|---|
| `apps/mobile/src/app/**` | route files (mostly 3 lines: import and render a screen) |
| `apps/mobile/src/features/**/*Screen.tsx` | screens |

## Routes
| Route (file) | Screen | What it does / hooks |
|---|---|---|
| `(auth)/login.tsx` | `auth/AuthForm` | email → code (+ name if new) → `signIn(token)`; `useAuthStart`, `useVerifyCode` |
| `(tabs)/_layout.tsx` | tabs | floating pill tab bar, icons only (light: white bar + black +; dark: near-black bar + white +) (`ui/TabBar`): Home, Groups, + FAB, Activity, Account; FAB intercepts `tabPress` → `/expenses/new` |
| `(tabs)/index.tsx` | `home/HomeScreen` | "Hi, {name}" (name in Doto), tinted balance hero card `home/HomeHero` (owe/owed/settled tint, glow, halftone strip, Doto amount, "You owe / Owed to you" tiles; ≈ total via `combineTotals` when rates known), then a Groups section above a Friends section (`home/HomeSection`: each card shrinks to its rows and scrolls inside itself when long); onboarding + import prompt when both are empty; `useBalances`, `useFx`, `useMe` |
| `(tabs)/groups.tsx` | `groups/GroupsScreen` | group list; New group, Import; `useGroups` |
| `(tabs)/add.tsx` | `Redirect` | only rendered on a deep link; redirects to `/expenses/new` |
| `(tabs)/activity.tsx` | `activity/ActivityScreen` | feed with Restore on deleted expenses; `useActivity`, `useRestoreExpense` |
| `(tabs)/account.tsx` | `account/AccountScreen` | name, default currency, appearance, All expenses/Spending/Import links, sign out, delete account; `useUpdateMe`, `useLogout` |
| `account/delete.tsx` | `account/DeleteAccountScreen` | mails a code, then `useDeleteAccount`; on success `signOut` with a notice |
| `expenses/new.tsx` (modal) | `expenses/ExpenseFormScreen` | add; `?groupId` / `?friendId` preselect who. Layout: who → description + amount card → one row of Paid by / Split / Date chips → Notes field → Receipt card (add / replace / remove), all on one screen |
| `expenses/[id]/index.tsx` | `expenses/ExpenseDetailScreen` | details, shares, receipt (upload/remove), comments, edit/delete/restore |
| `expenses/[id]/edit.tsx` | `expenses/ExpenseFormScreen` | edit; waits for `useExpense` + `useMe`, then builds `friendIds` from the expense's users |
| `friends/index.tsx` | `friends/FriendsScreen` | friend list with balances; `useFriends` |
| `friends/add.tsx` | `friends/AddFriendScreen` | add by email (+ name); then `router.replace` to the friend |
| `friends/[id].tsx` | `friends/FriendDetailScreen` | balance per group, shared expenses (`useExpenses({friendId})` + `useWithPending`), Add expense, Settle, Remove |
| `groups/new.tsx` | `groups/NewGroupScreen` | name, type, members from friends; `useCreateGroup` |
| `groups/[id]/index.tsx` | `groups/GroupDetailScreen` | cover band, name (no member avatars), my balance as a Doto hero (`BalanceHero`) + "You owe X / X owes you" lines (my rows of `simplifiedDebts`), expenses only (`useWithPending`); Add expense + Settle up are floating buttons bottom right (`GroupFabs`: labelled at rest, round icons while scrolling down). Balances detail + simplify toggle live in group settings |
| `groups/[id]/settings.tsx` | `groups/GroupSettingsScreen` | rename, type, currency, Balances (`GroupBalances`: simplify toggle, suggested payments, member balances), cover photo, members (add/remove), share invite link, leave, delete/restore |
| `settle.tsx` (modal) | `settle/SettleScreen` | pick a debt (`?groupId|friendId`, optional `from/to/currency`), amount, date → `useCreatePayment().fire` |
| `join/[code].tsx` | `join/JoinScreen` | invite preview → join → `/groups/<id>` |
| `import.tsx` | `import/ImportScreen` | in-app Splitwise import: how to export the .csv, pick it (`expo-document-picker`), preview vs Splitwise totals, match people (`ImportPeopleList`), import as a new group. Reached from Home/Groups empty states (onboarding) and Account |
| `expenses/index.tsx` | `expenses/AllExpensesScreen` | every expense by month with a debounced server search; `useExpenses`, `useWithPending` |
| `spending.tsx` | `spending/SpendingScreen` | spending by period/group/category in my default currency; `useSpending`, `useFx` |
| `+native-intent.tsx` | n/a | `redirectSystemPath` remembers join codes from incoming links |

Signed-in screens and modals are listed in `SIGNED_IN` / `MODALS` in `src/app/_layout.tsx`; add new routes there or they won't be reachable.

## Rules and invariants
- Route files stay thin; logic lives in `features/`.
- Modals: `expenses/new` and `settle` use `presentation: "modal"`.
- Android App Links for `/join/*` on `splitguys.bytesac.com` and `split-guys-wine.vercel.app` (`app.config.ts`).

## Tests
Screens have no component tests; pure helpers are tested (see [features.md](features.md)). `e2e/smoke.ts` drives the app over adb.

## Gotchas
- `edit.tsx` loads and errors inside a `Screen` with a close header. `GroupSettingsScreen` shows `ErrorState` + retry on error; leave/delete returns with `router.dismissTo("/groups")`. `JoinScreen` says "You're offline" on a network error instead of "link doesn't work". People on the expense who aren't friends (or left the group) are kept via `usePeople(w, expense.users)`.
- Friends and Groups use `CardList` (ui): a virtualized `FlatList` whose rows look like one card; the screen header scrolls with it (`Screen scroll={false}`).

## Known issues
F-01, F-07.
