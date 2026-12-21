# Web routes

> Every page route → its view → the main components and data hooks it uses. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/web/src/app/**/page.tsx` | route entry, sets `metadata.title`, renders a view |
| `apps/web/src/views/*.tsx` | view components |
| `apps/web/src/proxy.ts` | auth redirects for app routes |

## Public routes
| Route | Page file | View | Main components / notes |
|---|---|---|---|
| `/` | `app/page.tsx` | `LandingView` (`deleted` from `?deleted=1`) | `landing/ReceiptPile`, `landing/SmoothScroll`, `Logo` |
| `/login` | `app/(auth)/login/page.tsx` (in `Suspense`) | `LoginView` → `AuthForm` | `useAuthStart`, `useVerifyCode`, `safeNext` |
| `/signup` | `app/(auth)/signup/page.tsx` | none | `redirect("/login")` |
| `/privacy` | `app/privacy/page.tsx` | `PrivacyView` | `Logo` |
| `/download` | `app/download/page.tsx` | `DownloadView` (`playUrl` = `NEXT_PUBLIC_PLAY_STORE_URL`) | badge hidden when unset |
| `/delete-account` | `app/delete-account/page.tsx` | `DeleteAccountInfoView` | Google Play account-deletion URL: how to delete, what goes, what stays |
| 404 | `app/not-found.tsx` | `NotFound` (`signedIn` = cookie present) | |

## App routes (`app/(app)/`, wrapped in `AppShell`)
| Route | View | Data hooks | Main components |
|---|---|---|---|
| `/dashboard` | `DashboardView` | `useBalances`, `useFx`, `useGroups`, `useMe` | `BalanceHero`, `BalanceBadge`, `DashboardRail`, `PendingWrites`, `AddFriendDialog`, `NewGroupDialog`, `import/ImportCard` |
| `/groups` | `GroupsView` | `useGroups` | `NewGroupDialog` (`?new=1`), `BalanceBadge`, `Avatar` |
| `/groups/[id]` | `GroupView` (cover photo banner when set) | `useGroup`, `useMe`, `useFx` (header "Total spent · Your share" via `groupTotalsLine`) | `ExpenseList`, `GroupBalances`, `MyGroupDebts`, `InviteLink`; Expenses / Balances tabs (`Segmented`, local state) |
| `/groups/[id]/settings` | `GroupSettingsView` | `useGroup`, `useMe`, `useUpdateGroup`, `useAddMember`, `useRemoveMember`, `useDeleteGroup`, `useRestoreGroup` | `AddMemberForm`, `InviteLink`, `Switch` (simplify debts), `ConfirmDialog`, `GroupCoverPanel` (`useUploadGroupCover`, `useRemoveGroupCover`; reuses `ReceiptUploader`) |
| `/friends` | `FriendsView` | `useFriends`, `useBalances`, `useAddFriend` | `AddFriendDialog` (`?invite=1`), `BalanceBadge` |
| `/friends/[id]` | `FriendView` | `useFriend`, `useBalances`, `useGroups`, `useRemoveFriend`, `useAddFriend` | `ExpenseList` (friend filter), `ConfirmDialog`, `NotFound` |
| `/expenses` | `AllExpensesView` | `useGroups` | `ExpenseList` with a group filter and a debounced search box (server `q`, kept in `?q=` via `replaceState`; results skip pending rows; offline says search needs a connection) |
| `/activity` | `ActivityView` | `useActivity`, `useGroups`, `useMe`, `useRestoreExpense` | `InfiniteSentinel`, `MoneyText`, `Segmented` filter (`ACTIVITY_FILTERS` from core) |
| `/spending` | `SpendingView` | `useSpending`, `useFx`, `useMe` | `SpendingCharts` (`RankedBars`, `MonthBars`), `CategoryTile`; core `summarizeSpending`, `periodRange` |
| `/import` | `ImportView` | `usePreviewSplitwise`, `useImportSplitwise` | `import/ImportGuide`, `import/ImportPeople` |
| `/join/[code]` | `JoinView` | `useInvitePreview`, `useJoinGroup` | `EmptyState`, `States` |
| `/account` | `AccountView` | `useMe`, `useUpdateMe`, `useLogout` | `Segmented` (theme), `DeleteAccountDialog` (email code → `useDeleteAccount`) |

Overlays (`?add`, `?edit`, `?expense`, `?settle`) can open on any app route: see [README.md](README.md#overlays-via-query-params).

## Rules and invariants
- Every app route is listed in `proxy.ts` `APP` and `config.matcher`; add both when you add a route.
- Pages only set `metadata` and render a view.

## Tests
`apps/web/src/proxy.test.ts` (redirect rules); view tests `views/DeleteAccount.test.tsx`, `DownloadView.test.tsx`, `LandingView.test.tsx`, `PrivacyView.test.tsx`. E2E per journey in `apps/web/e2e/` (auth, balances, delete-account, download, expense-lifecycle, groups, import, journeys, landing, pwa-privacy, sidebar, splits, stale-session, theme).

## Gotchas
- `/groups?new=1` and `/friends?invite=1` open their dialog once; `useOnceParam` then drops the param (`history.replaceState`), so a refresh doesn't reopen it.
- Activity offers Restore only on the newest delete of an expense nothing restored since (core `restorableIds`); restoring toasts "Expense restored".
- Phones: bottom nav is Home · Friends · ＋ · Groups · Activity; Account is the avatar at the top of the Dashboard; All expenses is linked from Account.
- A deleted group hides Add expense / Settle up / invite and shows a "This group was deleted" banner with Restore.
- Activity filter with no match on loaded pages keeps the infinite sentinel, so older pages still load ("No payments yet" / "Older activity is still loading").

## Known issues
F-05, F-07.
