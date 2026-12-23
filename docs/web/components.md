# Web components

> Catalog of `apps/web/src/components`, grouped by purpose, with what each exports. Last verified against code: 2026-12-23.

## Files
All paths below are under `apps/web/src/components/`.

### UI primitives (`ui/`)
| File | Exports | Notes |
|---|---|---|
| `ui/button.tsx` | `Button`, `buttonStyles` | pill button; `arrow` adds the trailing circle arrow; `loading`, `size`, `variant` |
| `ui/dialog.tsx` | `Dialog` | Radix dialog as a centred modal or a right drawer |
| `ui/field.tsx` | `Field`, `Input`, `Textarea`, `FormError`, `Select` (native, `pill`), `inputStyles`, `pillStyles` | form fields |
| `ui/select.tsx` | `Select` | Radix select with the same props as a native `<select>` |
| `ui/segmented.tsx` | `Segmented`, `Chip` | pill track with a thumb; `Chip` toggles |
| `ui/switch.tsx` | `Switch` | |
| `ui/date-picker.tsx` | `DatePicker` | calendar popover with Today/Yesterday, replaces `<input type="date">` |

### Shell and navigation
| File | Exports | Notes |
|---|---|---|
| `AppShell.tsx` | `AppShell` | sidebar + mobile nav + overlays + toaster + live sync |
| `Sidebar.tsx` | `Sidebar` | ≥lg 248 px, collapsible to the 72 px rail |
| `MagnifyingDock.tsx` (+ `.css`) | `MagnifyingDock` | magnifying icon rail (after Bencho's, MIT) |
| `MobileNav.tsx` | `MobileNav` | <md floating pill: Home, Friends, centre FAB, Groups, Activity |
| `nav.ts` | `NAV`, `isActive`, `SIDEBAR_COOKIE`, `NavItem` | |
| `Overlays.tsx` | `Overlays` | query-param overlays (see [README.md](README.md)) |
| `OfflineBanner.tsx` | `OfflineBanner`, `OfflineBannerView` | |
| `Toaster.tsx` | `Toaster` | renders the `lib/toast` store |
| `PageHeader.tsx` | `PageHeader`, `Card`, `SectionLabel` | |
| `States.tsx` | `Skeleton`, `CardSkeleton`, `ListSkeleton`, `ErrorState` | |
| `EmptyState.tsx`, `NotFound.tsx` | `EmptyState`, `NotFound` | |
| `Logo.tsx`, `Landscape.tsx` | `Logo`, `Landscape` | wordmark; halftone SVG for sign-in and 404 |

### Expenses
| File | Exports | Notes |
|---|---|---|
| `AddExpenseModal.tsx` | `AddExpenseModal` | `?add` / `?edit`; loads context, mounts the composer, saves with `fire()`, then uploads a receipt |
| `ExpenseComposer.tsx` | `ExpenseComposer` | amount with currency pill, chip bar, `SplitEditor`, `PayerPicker` |
| `ComposerContext.tsx` | `ComposerContext` | "With you and…": group select, friend chips, "+ Add person" by email |
| `SplitEditor.tsx` | `SplitEditor` | split modes with a live preview from core `computeShares` |
| `PayerPicker.tsx` | `PayerPicker` | single payer select (one payer per expense) |
| `ExpenseList.tsx` | `ExpenseList`, `groupByMonth` | infinite list by month, merges pending rows (`useWithPending`); tapping a failed pending row retries it |
| `ExpenseRow.tsx` | `ExpenseRow` | date block, category tile, title/meta, lent/borrowed/settled |
| `ExpenseDrawer.tsx` | `ExpenseDrawer` | `?expense=<id>`: details, paid/owed, receipt, comments, edit/delete/restore |
| `ReceiptUploader.tsx` | `ReceiptUploader`, `RECEIPT`, `receiptProblem` | client checks mirror the server (≤4 MB, jpeg/png/webp) |
| `ReceiptPanel.tsx` | `ReceiptPanel` | thumbnail + Replace / Remove |
| `Comments.tsx` | `Comments` | thread with pill composer (`useCreateComment`); delete (always visible on touch) asks first, errors toast |
| `CategoryTile.tsx` | `CategoryTile`, `categoryLabel` | |
| `PendingWrites.tsx` | `PendingWrites`, `PendingWritesView` | only queued comments; other writes show in place |
| `InfiniteSentinel.tsx` | `InfiniteSentinel` | IntersectionObserver + button fallback |

### Balances, groups, friends
| File | Exports | Notes |
|---|---|---|
| `BalanceHero.tsx` | `BalanceHero` | dashboard totals; folds currencies into one ≈ total with `combineTotals` |
| `BalanceBadge.tsx` | `BalanceBadge`, `toneText` | number + words, never colour alone |
| `MoneyText.tsx` | `MoneyText` | `formatMoney` wrapper |
| `DashboardRail.tsx` | `DashboardRail` | settle shortcuts + five latest activity items |
| `GroupBalances.tsx` | `GroupBalances` | member nets + suggested debts with Settle |
| `MyGroupDebts.tsx` | `MyGroupDebts` | only my debts in a group, each with Settle |
| `SettleUpModal.tsx` | `SettleUpModal` | `?settle=1…`: pick a computed debt, `useCreatePayment().fire`; partial amounts OK ("₹X still owed after this"), the selection never jumps to another debt ("That balance is already settled."), more than owed is blocked (core `settleAmount`); queued payments come off their debt unless the response lists them (`recordedPaymentIds`), with a "Counting N payments still waiting to sync" note |
| `NewGroupDialog.tsx` | `NewGroupDialog` | |
| `AddFriendDialog.tsx` | `AddFriendDialog` | |
| `AddMemberForm.tsx` | `AddMemberForm` | by email (invites) or pick a friend |
| `InviteLink.tsx` | `ShareInviteButton`, `InviteLinkCard` | share sheet or clipboard for `/join/<code>` |
| `Avatar.tsx` | `Avatar`, `AvatarStack`, `GroupTile`, `tint` | |
| `ConfirmDialog.tsx` | `useConfirm`, `ConfirmBody` | promise-style confirm |
| `SpendingCharts.tsx` | `RankedBars`, `MonthBars` | single-hue charts |

### Import and landing
| File | Exports |
|---|---|
| `import/ImportCard.tsx` | `ImportCard` (empty-dashboard onboarding) |
| `import/ImportGuide.tsx` | `ImportGuide` (how to export from Splitwise) |
| `import/ImportPeople.tsx` | `ImportPeople`, `initialPicks`, `picksProblem`, `toPeople`, type `Pick` |
| `landing/ReceiptPile.tsx`, `Debris.tsx`, `LedgerPreview.tsx`, `SmoothScroll.tsx`, `trip.ts` | landing hero art, sample trip data, Lenis scrolling (landing only) |

## Rules and invariants
- Components read data through `@repo/api-client/react` hooks; mutations show results with `toast()`.
- Balance meaning is carried by words (`BalanceBadge`, `toneText`), colour only reinforces.
- Test ids used by e2e are listed in `apps/web/e2e/TESTIDS.md`; keep them when refactoring.

## Tests
`BalanceHero.test.tsx`, `ConfirmDialog.test.tsx`, `ExpenseRow.test.tsx`, `SplitEditor.test.tsx`, `OfflineSync.test.tsx`, `money.test.tsx`, `misc.test.tsx`.

## Gotchas
- `AddExpenseModal` keeps the modal open if the receipt upload fails after save; saving again edits the saved expense (`savedId`) instead of adding another.
- Reasons are visible text, not tooltips: a member with a balance shows "Has a balance here · settle up before removing"; a failed row shows "Couldn't save: <reason> · tap to retry".
- Removing a receipt asks first (`ReceiptPanel`). `Segmented` is a radio group. Date-picker days are labelled "19 Dec 2026".
- Field styles (`inputStyles`, `pillStyles`) live in `ui/styles.ts` (no "use client"), shared by `field.tsx` and `select.tsx`.
- Person subtitles use core `userMeta` ("Invited", "Account deleted"); expense row labels use core `netLabel` ("not involved", "you’re even", "settled", "you lent", "you borrowed").

## Known issues
None.
