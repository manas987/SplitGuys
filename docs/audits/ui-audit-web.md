# Web UI audit (apps/web)

Date: 2026-12-11. Build: local dev server (`localhost:3000`).
Compared against: `docs/product/design-system.md` and the reference images in `~/Desktop/ui references` (Caravan 10.07.48, Kora 10.08.07, Grain 10.12.33, Recline 10.14.53, travel app 11-17 5.43.15, and the rest of the 12-11 set).

**Method.** A throwaway Playwright script took full-page screenshots at 1440x900 (`-d-`) and 390x844 (`-m-`, `isMobile`, touch), in light and dark (`prefers-color-scheme`; the app follows the system theme unless Account → Theme overrides it). It also measured every interactive element at both widths to find tap targets under 44px, and computed WCAG contrast from the tokens in `globals.css`. Seeded accounts were used for the populated screens. A freshly signed-up user was used for the empty states. Screenshots are in
`/private/tmp/claude-501/-Users-manaskushwaha-Desktop-projects-Splitwise/53bc29f8-745e-411f-8ab0-039df33a5e8e/scratchpad/ui-web/`, named `<nn>-<screen>-<d|m>-<light|dark>.png`.

Note: the round "N" badge in the bottom-left of every screenshot is the Next.js dev indicator. It does not ship and is not counted.

Severity: **P1** broken, ugly or failing accessibility · **P2** noticeable · **P3** polish.

**Totals: 63 issues (P1 7, P2 31, P3 25).**

---

## Global / design system

1. **P1 · Money colors fail WCAG AA in light mode.** Measured contrast: `--owe #E0592A` is 3.73:1 on white and 3.2:1 on `--owe-bg`. `--owed #1F8A5B` is 4.33:1 on white and 3.77:1 on `--owed-bg`. These colors carry every badge ("you owe ₹603.00"), the 11px "YOU BORROWED / YOU LENT" micro labels, and the stat tiles, all at 11–15px. They need at least 4.5:1. Screens: `21-dashboard-d-light.png`, `24-group-expenses-d-light.png`.
   **Fix:** In `app/globals.css`, darken the light-mode text variants, e.g. `--owe: #B8441A` (about 4.9:1 on `#FCEAE1`) and `--owed: #17704A`. Keep the brighter hue for large serif amounts only, through a separate `--owe-display` token. Dark mode already passes (`#FF7A4D` on `#3A1C10` is 6.0:1).

2. **P1 · `text-faint` is used for real text.** `#9C978D` measures 2.67:1 on `bg` and 2.91:1 on white. It is used for "not involved" in expense rows, "invited", placeholders and the debt arrows. **Fix:** Use `text-muted` for any text that carries meaning, and keep `text-faint` for disabled or decorative elements. Check `components/ExpenseRow.tsx` (the not-involved label) and `components/ui/field.tsx` (`placeholder:text-faint`, which is fine only if every input also has a visible label).

3. **P1 · Tap targets are under 44px at mobile width, across the app.** Measured at 390px:
   - Segmented tabs: 32px tall (`ui/segmented.tsx`, `h-8`).
   - Split include checkboxes: 20×20 (`SplitEditor.tsx`).
   - `Button size="sm"`: 32px (Settle, Remove, Edit, Delete, Remove friend).
   - Dialog close button: 36px.
   - Comment send button: 36px.
   - Chips: 36px.
   - "Remove receipt": 96×22.
   - Back link "← Goa Trip": 22px tall.

   **Fix:** On `< md`, make `sm` and segmented buttons at least `h-11`, or add a `::before` hit area with `inset:-6px`. Make the whole split row a `<label>` so a tap anywhere toggles it. Make `D.Close` `size-11`.

4. **P2 · No toast or feedback system exists.** There is no toast, Sonner or snackbar in `src`. Saving an expense, recording a payment, deleting an expense, removing a member, adding a friend and posting a comment all close silently or do nothing visible. The design system specifies an ink pill toast with Undo. **Fix:** Add one tiny `Toaster` (context plus a fixed pill at `bottom-24 md:bottom-6`) in `components/AppShell.tsx`. Fire it from the mutation `onSuccess` handlers. Expense delete, which is currently immediate, should get "Deleted · Undo".

5. **P2 · Destructive actions are inconsistent.** Delete group uses a native `confirm()` (`GroupSettingsView.tsx:128`). Leave group (`:120`), Remove member (`:107`) and expense Delete (`ExpenseDrawer`) have no confirm at all. Remove friend uses a native `confirm()` (`FriendView.tsx`). **Fix:** Add one `ConfirmDialog` on the existing `ui/dialog.tsx` with `width={400}`, the destructive button on the right and `danger-solid`. Use it for leave, remove and delete-group. Expense delete can stay one-tap if it gets an Undo toast.

6. **P2 · Selects have no chevron.** `Select` in `ui/field.tsx` sets `appearance-none pr-10` but renders no icon. The Type and Default currency fields in group settings and New group look like read-only text fields (`25-group-settings-d-light.png`, `23b-new-group-empty-submit-m-light.png`). Meanwhile the Account currency select and the composer "Paid by" select show the native chevron, so selects look different from screen to screen. **Fix:** Wrap the select in `relative` and add an absolutely placed `<ChevronDown className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted"/>`. Use the same wrapper everywhere.

7. **P2 · Avatars and tiles keep their light pastel fills in dark mode.** The `A/B/C/E` avatars, category tiles and group tiles stay `#F6E3D3`-style pastels on `#1A1A18` (`21-dashboard-d-dark.png`, `24-group-expenses-m-dark.png`, `30-add-expense-m-dark.png`). They read as glaring blobs. The design system says to use the same hue at 18% opacity. **Fix:** In `components/Avatar.tsx` and `CategoryTile.tsx`, set the fill as `color-mix(in srgb, <pastel> 18%, var(--surface))` under dark mode, with the text in the full-strength hue.

8. **P2 · Mobile modals are bottom sheets without sheet affordances.** `ui/dialog.tsx` docks the modal at the bottom under `sm`, but it has no grabber, no swipe-to-dismiss, and the header scrolls away with the content (`33b-add-expense-scrolled-m-light.png`: the title stays but sections slide under it with no divider). **Fix:** Add a 36×4 `bg-border-strong` grabber above the title on `< sm`. Give the header `sticky top-0 glass border-b` once the content has scrolled.

9. **P2 · Mobile segmented controls overflow.** On mobile the split-mode control cuts "Adjust" at the right edge with no scroll cue (`30-add-expense-m-light.png`, `31-split-percent-m-light.png`). **Fix:** In `SplitEditor.tsx`, use symbol labels on `< sm` as the design system suggests (`= · 1.23 · % · ⅟ · ±`), with full words in `aria-label` and a `title`. Alternatively, use `grid grid-cols-5` with `text-[12px]` so all five always fit.

10. **P3 · Disabled primary buttons render as mid-grey pills.** `opacity-40` on ink gives `#A1A09F` with white text (`25-group-settings-d-light.png` "Save changes", `30-add-expense-d-light.png` "Save"). This looks muddy against the paper background and does not explain why the button is disabled. **Fix:** Keep the button disabled, but show the reason next to it in `caption`, e.g. "Enter an amount" or "No changes". For Settings, hide Save until the form is dirty.

11. **P3 · Group placeholder icon is a "◆" glyph.** `Avatar.tsx:39` maps `other: "◆"`. `FriendView.tsx:52` hard-codes `GroupTile type="other"`, so on the friend page "Goa Trip" (a trip) shows ◆ instead of ✈️. The dashboard Groups tab also shows ◆ for Goa Trip (`21b-dashboard-groups-d-light.png`) while `/groups` shows ✈️. **Fix:** Pass the real group type through the friend and balances API payloads. Replace ◆ with a lucide `Users` icon or the group's initial.

12. **P3 · Every expense gets the same category icon.** Dinner, Scuba, Hotel and Taxi all show the same `$` receipt tile (`24-group-expenses-d-light.png`). The composer's category tile does not look tappable, so users never set a category. **Fix:** In `ExpenseComposer.tsx`, give the tile a small ▾ badge and a hover ring, and auto-suggest a category from description keywords (taxi→transport, dinner→food).

## Landing (`views/LandingView.tsx`, `components/Landscape.tsx`)

13. **P2 · The halftone sun is clipped flat on top at desktop width** (`01-landing-d-light.png`, `01-landing-d-dark.png`, around x=1080 and y=416). The circle crosses the top edge of the landscape SVG, so it reads as a rendering bug. **Fix:** In `Landscape.tsx`, move the sun's `cy` down so `cy - r ≥ 0`, or give the SVG `overflow="visible"`, and keep `preserveAspectRatio` from cropping the top.

14. **P2 · No "Sign in" link at mobile width.** `LandingView.tsx:24` sets `hidden sm:inline-flex`, so returning users on a phone only see "Get started", which leads to signup (`01-landing-m-light.png`). **Fix:** Show "Sign in" as a ghost text link at all widths, or put it under the hero CTA as "Already have an account? Sign in".

15. **P3 · The dark-mode landscape inverts badly.** The nearest hill becomes a flat light-grey slab (`#A39F96`) that is the brightest thing on the page (`01-landing-d-dark.png`). The references (HU1jo00W0AAaci-.jpg, Stardust 10.08.50) keep dark scenes low-key. **Fix:** In dark mode, set `--art-near` to about `#3A3A36` and `--art-far` to about `#22221F`, so depth comes from dot density rather than brightness.

16. **P3 · The landing page is thin compared with the references.** It has a hero, three cards and a one-line footer: no product preview, and the nav links ("How it works", "Open source") only scroll a short page. Caravan and Roamfield pair the hero with a product shot. **Fix:** Add a framed screenshot of the dashboard or a "split preview" card under the hero, and add the engraved footer art the design system calls for.

## Auth (`app/(auth)/layout.tsx`, `views/AuthForm.tsx`)

17. **P2 · Validation uses native browser bubbles.** Submitting empty fields or "not-an-email" shows Chrome's "Please include an '@'…" tooltip (`03c-signup-invalid-m-light.png`), which looks different in every browser and ignores the theme. There is no password-rule hint before submit. **Fix:** Add `noValidate` on the form, validate on blur and submit, and render errors through `Field error=` (it already supports `error`). Add a `caption` hint under the password field, e.g. "At least 8 characters".

18. **P2 · No illustration on mobile auth.** The aside is `hidden lg:flex`, so phones and tablets get a bare form with a centered logo above a left-aligned headline (`03c-signup-invalid-m-light.png`). The design system's mobile auth puts a halftone landscape in the top 55%. **Fix:** On `< lg`, render a short `Landscape` band (about 180px) at the top. Left-align the logo so it matches the headline.

19. **P3 · Desktop auth has a large dead zone.** The left panel's copy sits at the top while the art sits at the bottom, leaving about 280px of empty space between them (`02c-login-error-d-light.png`). The form on the right is vertically centered and does not line up with the headline. **Fix:** Use `justify-between` on the aside and put the headline at about 40% height, or top-align the form with the headline.

20. **P3 · Login is missing standard affordances.** There is no show/hide password toggle, no "Forgot password?" link (even a disabled one), and no `autocomplete="current-password"` / `new-password` hints were seen in the screenshots. **Fix:** Add an eye icon button inside the password `Input` and set the `autocomplete` attributes in `AuthForm.tsx`.

21. **P3 · The form error banner uses `owe-bg` (orange) behind `danger` red text** (`02c-login-error-d-light.png`). This mixes the money-direction color with the error color, which the design system forbids. **Fix:** In `FormError` (`ui/field.tsx`), use a dedicated `--danger-bg`, about `#FBE7E5` in light and `#3A1614` in dark.

## App shell (`components/Sidebar.tsx`, `components/MobileNav.tsx`, `AppShell.tsx`)

22. **P2 · Sidebar status dots rely on color alone.** Orange, green and grey 6px dots next to each group and friend (`21-dashboard-d-light.png`) carry meaning only through color. **Fix:** Add `aria-label`/`title` ("you owe" or "owes you") and a visible trailing compact amount on hover. At minimum, use `●` for owe, `○` for owed and `–` for settled.

23. **P2 · The sidebar shows empty section headers.** For a new user, and while loading, "GROUPS" and "FRIENDS" render with nothing under them, and the user card is missing during load (`10-empty-dashboard-d-light.png`, `20-loading-groups-d-light.png`). **Fix:** Hide an empty section, or show a muted "+ New group" / "+ Add friend" row. Render a skeleton user card so the layout does not shift.

24. **P3 · The sidebar is missing the search (⌘K) and user menu from the design system.** The bottom user card looks clickable (white card) but does nothing visible: no chevron and no menu. **Fix:** Either make the card a link to `/account` with a chevron, or add the search pill and keep the card static, with a flatter style and no card chrome.

25. **P3 · The mobile nav sits on top of the last list row while scrolling.** `pb-32` covers the final scroll position, but the glass pill sits over content mid-scroll, and the design system asks for hide-on-scroll-down. **Fix:** Add a small scroll-direction hook in `MobileNav.tsx` that applies `translate-y-[calc(100%+24px)]` while scrolling down.

## Dashboard (`views/DashboardView.tsx`)

26. **P2 · The hero shows "$0.00" in black ink inside the "YOU ARE OWED" tile, next to a green ₹400.00** (`21-dashboard-d-light.png`). The zero adds noise and breaks the color rule. **Fix:** Omit zero currencies from the stat tiles. If a tile is entirely zero, show "—" in `text-muted`.

27. **P2 · The multi-currency hero repeats "you owe" on each line, and the labels drift.** "₹203.00 you owe" and "$7.50 you owe" use the same 40px serif size, so neither is primary, and the trailing labels sit at different x positions. **Fix:** Make the default currency the `display` line and put the other currencies in a `title-2` row beneath it ("+ $7.50 you owe"). Alternatively, use one "you owe" label above a stacked list of amounts.

28. **P2 · Desktop uses about 40% of the canvas.** At 1440px the dashboard is a hero plus a two-row list, with about 450px of empty paper below and no right rail (`21-dashboard-d-light.png`). The design system specifies a 320px right rail with recent activity and totals. **Fix:** Add `lg:grid lg:grid-cols-[1fr_320px]` with a "Recent activity" card (the five latest items from the activity query) and quick "Settle with Alice" shortcuts.

29. **P2 · The empty-state CTA is a blue text link** ("Go to friends", `DashboardView.tsx:65`, `10-empty-dashboard-d-light.png`). Every other empty state uses the ink pill ("Start a group →"). **Fix:** Use `<Button arrow>` that opens the Add friend dialog directly instead of navigating away.

30. **P3 · "Settle up" stays enabled when there is nothing to settle.** On a fresh account it opens a modal whose only content is "You're all settled up." with no button (`16-empty-settle-d-light.png`). **Fix:** Disable or hide Settle up when every total is zero. The empty settle modal should still get a primary "Done" button.

31. **P3 · Friend rows with several currencies stack badges into two lines on mobile, repeating "you owe"** (`21-dashboard-m-light.png`, Alice). **Fix:** Add a single `BalanceBadge` variant that joins the amounts: "you owe ₹603.00 · $7.50".

## Groups list & New group (`views/GroupsView.tsx`, `components/NewGroupDialog.tsx`)

32. **P2 · The empty state shows the CTA twice and dead filters.** A fresh user sees the header "New group", the empty-state "Start a group", and All/Outstanding/Settled chips over nothing (`11-empty-groups-m-light.png`). **Fix:** Hide the filter chips when there are no groups. Keep one CTA, the one in the empty state.

33. **P3 · On the group card, balance badges are right-stacked while avatars are left-aligned, and their baselines do not match** (`22-groups-d-light.png`). The card also lacks the per-person caption lines from the design system ("You owe Alice ₹603"). **Fix:** Put the badges in one wrapping row under the title, and the avatar stack on the right.

34. **P2 · New group gives no reason why "Create group" is disabled, and has no inline error** (`23b-new-group-empty-submit-m-light.png`). **Fix:** Enable the button, and on submit show `Field error="Give the group a name"`. Autofocus is already correct.

## Group detail (`views/GroupView.tsx`, `components/GroupBalances.tsx`, `components/ExpenseRow.tsx`)

35. **P1 · Suggested-payment rows truncate names to unreadable stubs on mobile:** "Eri…", "You o…", "Carol …" (`24b-group-balances-m-light.png`). Two 32px avatars, an arrow, the amount and the Settle button leave about 40px for the sentence. **Fix:** In `GroupBalances.tsx:58`, on `< sm` drop the avatars (keep the from→to text) or use a two-line layout: the sentence on line 1, then the amount and Settle on line 2 (`flex-wrap`, `basis-full` for the text).

36. **P2 · Expense row meta truncates the amount** ("Alice paid $90.…", "Carol paid Alice ₹2…", `24-group-expenses-m-light.png`). The amount is the important part of the meta line. **Fix:** In `ExpenseRow.tsx:51`, put the amount in a non-shrinking span (`shrink-0`) and truncate only the name. Shrinking the date block on mobile (`w-10`) also frees about 12px.

37. **P2 · No back navigation on mobile group detail.** The header starts with a tiny "✈️ Trip" label, and there is no back icon to Groups (`24-group-expenses-m-light.png`). The design system's mobile group screen has a cover with back and settings icon buttons. **Fix:** Add a 40px circular back `Button size="icon"` at the top-left on `< lg` (the same pattern as the settings link). Optionally add the 200px halftone cover described in the design system.

38. **P3 · Balance rows split one debt per currency** ("You owe Alice ₹203.00", then "You owe Alice $22.50" as a separate row with its own Settle button). The members list repeats the same numbers that already appear in the right rail and header. **Fix:** Group debts by pair, with one row and a stacked amount. In the settle modal, preselect the first currency and offer the others as chips.

39. **P3 · The right-rail "Members" card duplicates the avatar stack and shows no balances.** **Fix:** Show each member's net in the rail (the data is already in Balances) or drop the card in favour of totals ("Total spent ₹15,012"), as the design system specifies.

## Group settings (`views/GroupSettingsView.tsx`, `components/AddMemberForm.tsx`)

40. **P2 · The settings column is centered while every other page is left-aligned.** The content starts at x=508 instead of x=280 (`25-group-settings-d-light.png`), so the title jumps when navigating from the group page. **Fix:** Use `max-w-[672px]` without `mx-auto`, so the column sits on the same left edge as the other pages.

41. **P2 · The "Add someone" row breaks the card's grid.** The inputs are 40px tall (48px elsewhere), the row padding is 16px while the card uses 20px, and the "Add" button sticks out past the card's inner edge (x=1163 vs 1159). **Fix:** In `AddMemberForm.tsx`, use the shared `Input` (`h-12`) and `px-5` to match the rows above. A combobox with friend suggestions would be better than a bare email field.

42. **P2 · "Delete group" is a solid red button at rest**, next to an outlined "Leave group" (`25-group-settings-d-light.png`). The design system says ghost danger at rest and red fill only inside the confirmation. **Fix:** Use `variant="danger"` here and `danger-solid` in the new ConfirmDialog (see #5).

43. **P3 · "Remove" shows for members with outstanding balances** (Alice is owed ₹1,406). Removing her silently is risky. **Fix:** Disable Remove with a tooltip "Settle Alice's balance first", or warn in the confirm dialog.

## Add / edit expense (`components/AddExpenseModal.tsx`, `ExpenseComposer.tsx`, `SplitEditor.tsx`, `PayerPicker.tsx`)

44. **P1 · Percent, Shares and Adjust modes hide member names on mobile.** Only the initials avatar (A/B/C/E) remains, so "A 10%" cannot be told apart reliably (`31-split-percent-m-light.png`). This happens because the input (`w-24`), the suffix (`w-10`) and the preview (`w-20`) take about 200px. **Fix:** In `SplitEditor.tsx:69-92`, on `< sm` hide the per-row preview column (show it under the name as a `caption` instead) and shrink the input to `w-20`. The name must never truncate to nothing.

45. **P1 · Multi-payer starts every payer at 0.00, which then blocks the split preview.** After "Multiple people" is tapped, all payers show 0.00, every Equally row shows "—", and the error "Someone has to pay." appears at the bottom, far from its cause (`32-multi-payer-modal-d-light.png`, `33b-add-expense-scrolled-m-light.png`). **Fix:** Prefill the current payer with the full amount when switching modes. Show the "₹X left" footer in `owe` color while it is non-zero and `owed` when it balances. Put errors directly under the section that causes them. There is also no clear way back to single payer: make the toggle read "Single payer" when active.

46. **P2 · The glass sticky footer smears the content underneath.** A blurred white blob shows through at the bottom-left of the footer (`30-add-expense-d-light.png`, around x=440–670, and `31-*-modal`). `glass` (`backdrop-filter: blur`) over the dashed receipt drop zone causes it. **Fix:** In `ExpenseComposer.tsx:169`, use a solid `bg-surface` for the footer. Glass is meant for the nav and sheet header only.

47. **P2 · Exact, Percent and Shares modes show redundant controls.** Each row has a checkbox, an input and a "—" preview (`31-split-exact-modal-d-light.png`). The checkbox duplicates "enter 0", and "—" next to a filled input looks broken. **Fix:** In non-equal modes, drop the include checkbox (a value of 0 excludes the member). Show the preview only in Percent and Shares, where it converts to money.

48. **P2 · A brand-new user can open Add expense with only "You" in the split** (`15-empty-add-expense-m-light.png`). There is no way to add a person from the modal, so the expense is pointless. **Fix:** Replace the "With you and [No group]" native select with a combobox chip input (friends plus groups, with "Invite by email…" as the last option), as in the design system's "With you and: [chips] [+]".

49. **P3 · The date chip shows a raw numeric date** ("11/12/2026"), which is ambiguous between en-GB and en-US. **Fix:** Show "Today", "Yesterday" or "11 Dec" as the chip label, and keep the native `<input type="date">` visually hidden behind it (`showPicker()` on click).

## Expense drawer (`components/ExpenseDrawer.tsx`, `components/Comments.tsx`, `ReceiptUploader.tsx`)

50. **P2 · The comment composer is not pinned, and the receipt crowds out the thread.** On both widths you must scroll past the receipt and an always-visible "Replace receipt" drop zone to reach comments, and the input is at the very end of the flow (`41b-expense-drawer-comments-scrolled-m-light.png`). **Fix:** Make the composer `sticky bottom-0 bg-surface border-t` in the drawer. Collapse the receipt to a 96px thumbnail chip that opens a lightbox, with Replace and Remove in a small menu. Remove the "Replace receipt" drop zone while a receipt exists.

51. **P3 · The drawer header and meta chips have weak hierarchy.** The header says just "Expense" above the real title. The meta chips (date, group, INR, General) are bordered pills that look tappable but do nothing. "Owed by" is in random order (Alice, Erin, You, Carol). **Fix:** Use the description as the dialog title (keep `D.Title` for a11y) and render the chips as flat `bg-bg-subtle` tags, or make group and date link somewhere. Sort the shares as payer first, then You, then alphabetical.

52. **P3 · The comment send button is the only accent-blue filled control in the app.** It shows as a washed-out blue circle when disabled (`41b-…`). Your own comment bubble also shows your own avatar. **Fix:** Use the ink circle (`bg-ink text-on-ink`) as in the Kurage reference. Drop the avatar on your own bubbles.

## Settle up (`components/SettleUpModal.tsx`)

53. **P2 · The amount and currency group is off-center.** The INR pill sits far left while the amount is centered on its own text (`50-settle-d-light.png`, `50b-settle-prefilled-m-light.png`). The debt list's selected state is only a 6px dot, and its rows read identically ("You → Alice") apart from the amount. **Fix:** Wrap the pill and amount in one `inline-flex items-baseline gap-3` and center that. Show the selected debt row with an ink ring or check, and include the currency code in the row text.

54. **P3 · There is no success state after "Record payment".** The modal just closes. The design system specifies a meadow "All square with Alice." screen, and the empty-settle illustration already exists. **Fix:** After success, swap the modal body to the existing green landscape, "All square with {name}.", and a Done button, or at least fire a toast (see #4).

## Friends (`views/FriendsView.tsx`, `views/FriendView.tsx`, `AddFriendDialog.tsx`)

55. **P1 · On friend detail at mobile width, the group name collapses to one letter ("G")** next to two badges (`61-friend-detail-m-light.png`). `FriendView.tsx:53` uses `flex-1 truncate` without `min-w-0`, and `BalanceBadge` does not shrink. **Fix:** Add `min-w-0` to the name span and let the badges wrap under the name on `< sm` (`flex-wrap`, with the badges in a `basis-full sm:basis-auto` row).

56. **P2 · The friends list disagrees with the sidebar and dashboard.** `/friends` shows Alice and Carol, but the sidebar and dashboard also list Erin (an invited user, "you are owed ₹400") (`60-friends-d-light.png` vs `21-dashboard-d-light.png`). A user owed money cannot find that person on the Friends page. **Fix:** Use one source for "friends", including invited users with an "invited" caption, in `FriendsView.tsx` and `Sidebar.tsx`.

57. **P3 · Friend header alignment.** The 88px avatar is centered while the name, email and badges are top-aligned beside it, and the actions float on the right at a different height on desktop (`61-friend-detail-d-light.png`). "Remove friend" at the bottom is indented 14px from the content edge. **Fix:** Use `items-center` on the header row and move "Remove friend" into a `⋯` overflow menu next to the actions.

## Activity / All expenses (`views/ActivityView.tsx`, `views/AllExpensesView.tsx`)

58. **P2 · Activity filter chips wrap onto two lines on mobile** ("Comments" drops to its own line, `70-activity-m-light.png`). **Fix:** `ActivityView.tsx:69`: replace `flex-wrap` with `flex overflow-x-auto no-scrollbar -mx-5 px-5`, or use the Segmented control.

59. **P3 · Activity rows are vague and flat.** They read "Alice added someone to Goa Trip" (who?) and "You commented on 'Hotel'" without the comment text, with no bold on actor or object and no unread dot, despite the design system's activity spec. **Fix:** Include the target name and a comment excerpt in the caption, bold the actor and object, and add the 6px accent unread dot.

60. **P3 · All expenses lacks cross-group context.** Rows do not say which group they belong to, and there is no search or filter, so with more than one group the list is ambiguous (`71-all-expenses-d-light.png`). **Fix:** Append "· Goa Trip" to the meta line in `ExpenseRow` when it is rendered outside a group. Add group and person filter chips like Activity.

## Account / 404 / loading

61. **P3 · "Sign out" sits under "About".** Account has only Preferences and About, so Sign out ends up grouped with the GitHub link (`72-account-m-light.png`). **Fix:** Put Sign out in its own card at the bottom, centered danger text.

62. **P2 · The public 404 offers "Back to dashboard" to signed-out users**, which just bounces them to login. The page has no logo or home link, and the content sits in the top half (`04-404-public-m-light.png`). **Fix:** In `components/NotFound.tsx`, show "Go home" (`/`) when there is no session, add the `Logo`, and vertically center with `min-h-[70dvh] grid place-items-center`. The 404 sun is a flat disc while the landscape is halftone; use the same halftone fill.

63. **P3 · Skeletons are nearly invisible.** `bg-subtle` on `bg` is about 1.05:1, and the shapes do not resemble the real cards (`20-loading-groups-d-light.png`). **Fix:** In `States.tsx`, use `bg-surface border border-border` cards with inner `bg-bg-subtle` bars (avatar circle plus two lines) and a subtle shimmer that respects `prefers-reduced-motion`.

---

### Top 5 to fix first
1. #1 / #2: money and faint colors fail AA (token change in `globals.css`).
2. #35 / #44 / #55: names truncated to nothing on mobile (debt rows, split editor, friend groups).
3. #45: multi-payer starts at 0 and blocks the split.
4. #4 / #5: no toasts, and inconsistent or missing destructive confirms.
5. #3: sub-44px tap targets across mobile (segmented, checkboxes, `sm` buttons, close).

---

## Resolution

Date: 2026-12-11. Re-shot every screen at 1440 and 390 (light and dark) into `scratchpad/ui-web-after/`. Gate: web `bun test` 413/413, check-types, check-size, Playwright 21/21.

| # | Status |
|---|---|
| 1 | Fixed. `--owe #B8441A` and `--owed #17704A` in light mode; added `--owe-display` and `--owed-display` for serif amounts 24px and up. `app/contrast.test.ts` checks every text token pair is at least 4.5:1 in both themes, and that the two dark blocks match. |
| 2 | Fixed. No `text-faint` is left on text that carries meaning. Placeholders use `text-muted`. |
| 3 | Fixed. A `hit` utility gives at least a 44×44 tap area to buttons, segmented tabs and chips. The whole split row is now the include toggle. Dialog close is `size-11`, comment send is 40px plus `hit`, and the back link has a hit area. "Remove receipt" became a `sm` button. |
| 4 | Fixed. `lib/toast.ts` (tested) plus `Toaster` in AppShell. Toasts fire on expense add/edit, delete (with Undo), payment, comment, member add/remove, friend add/remove, group update/leave, group delete (with Undo), and account changes. |
| 5 | Fixed. `ConfirmDialog` / `useConfirm` (tested, 400px, `danger-solid` on the right) covers leave group, remove member, delete group and remove friend. Expense delete stays one tap and gets Undo. |
| 6 | Fixed. One `Select` with a chevron (full-size and `pill` variants) is used for every select. |
| 7 | Fixed. A `tinted` utility uses the full pastel in light mode, and an 18% pastel with pastel text in dark mode. It applies to avatars, group tiles and category tiles. |
| 8 | Fixed. Below `sm`, sheets get a grabber and swipe-down-to-close on the header. The glass header gains a divider once the content scrolls. |
| 9 | Fixed. `grid-cols-5`, with symbols below `sm` (`= 1.23 % ⅟ ±`) and full words in `aria-label` and `title`. |
| 10 | Fixed. The composer footer shows why Save is disabled. Settings shows Save and Discard only when the form is dirty. |
| 11 | Fixed. The real group type is looked up from the groups list. "Other" groups show a lucide `Users` icon instead of ◆. |
| 12 | Fixed. The category tile has a ▾ badge and a hover ring. The category is auto-suggested from description keywords until the user picks one (tested). |
| 13 | Fixed. The sun is a halftone disc positioned in CSS and sized by height, so the `slice` crop cannot clip it. |
| 14 | Fixed. "Sign in" shows at every width. |
| 15 | Fixed. The dark landscape tokens are now low-key (`#22221F`, `#2E2E2B`, `#3A3A36`). |
| 16 | Partly fixed. Added a framed group-ledger preview card under the hero. Skipped the engraved footer art: it needs new illustration work. |
| 17 | Fixed. `noValidate`, with inline errors on blur and on submit (`authProblems`, tested) and an "At least 8 characters" hint. |
| 18 | Fixed. A 180px landscape band with a left-aligned logo shows below `lg`. |
| 19 | Fixed. The aside uses `justify-between` with the headline raised. The form is vertically centered. |
| 20 | Fixed. Added a show/hide password toggle and a "Forgot password?" note. The `autocomplete` attributes were already set. |
| 21 | Fixed. New `--danger-bg` token. `FormError` and the login error use it. |
| 22 | Fixed. Status marks differ in shape as well as color (● you owe, ○ owes you, ◐ mixed, – settled) and have a `title` and an sr-only label. |
| 23 | Fixed. Skeleton rows while loading, "+ New group" / "+ Add friend" rows when a section is empty, and a skeleton user card. |
| 24 | Partly fixed. The user card links to /account and has a chevron. Skipped the ⌘K search: there is no global search API. |
| 25 | Fixed. The mobile nav hides while scrolling down and comes back on scroll up. |
| 26 | Fixed. Zero amounts are left out of the stat tiles, and an empty tile shows "—" (tested). |
| 27 | Fixed. The default currency is the display line. Other currencies sit in a "+ $7.50 you owe" row below it (tested). |
| 28 | Fixed. A 320px right rail at `lg` with "Settle up" shortcuts and the five latest activity items. |
| 29 | Fixed. The empty state uses an ink pill that opens Add friend / New group in place. |
| 30 | Fixed. Settle up is disabled when every total is zero. The empty settle modal has a Done button. |
| 31 | Fixed. `BalanceBadge` joins same-direction currencies into one pill, e.g. "you owe ₹603.00 · $7.50" (tested). |
| 32 | Fixed. Chips and the header button are hidden when there are no groups. The only CTA is the empty-state one, which carries `new-group-button`. |
| 33 | Partly fixed. Badges sit left and avatars right on one row. Skipped the per-person caption lines: the groups list payload has no per-pair debts. |
| 34 | Fixed. "Create group" is always enabled, and submitting without a name shows the error "Give the group a name." under the field. |
| 35 | Fixed. Below `sm`, debt rows drop the avatars and put the sentence on its own line, with the amount and Settle on the next. |
| 36 | Fixed. The amount is a `shrink-0` span and only the name truncates. The date block is narrower on mobile. |
| 37 | Partly fixed. Added a 40px circular back button below `lg`. Skipped the halftone cover: it is optional in the audit. |
| 38 | Skipped. Grouping debts by pair would break the e2e contract of one `debt-row` per debt and currency. |
| 39 | Fixed. The rail Members card shows each member's net ("gets ₹… / owes $…"). |
| 40 | Fixed. Settings and Account use `max-w-[672px]` without `mx-auto`, so they share the left edge with other pages. |
| 41 | Fixed. The shared `h-12` inputs, `px-5` row padding and an `lg` Add button. Friend chips are the suggestions. |
| 42 | Fixed. Delete group is a ghost danger button at rest. The solid red is only in the confirm dialog. |
| 43 | Fixed. Remove is disabled for members with a balance, with the tooltip "Settle X's balance first". |
| 44 | Fixed. Below `sm` the preview moves under the name as a caption and the input is `w-20`, so the name always shows. |
| 45 | Fixed. Switching to "Multiple people" prefills the current payer with the full amount (tested). The toggle reads "Single payer" when active. The "left" footer is `owe` until it balances, then `owed`. Payer errors show under Paid by. The split preview ignores payer problems (tested). |
| 46 | Fixed. The composer footer is solid `bg-surface`. |
| 47 | Fixed. Exact, Percent and Shares list everyone with no checkbox, and a 0 leaves a person out (tested). Adjustment keeps the toggles because its rest is split equally. Exact hides the preview. |
| 48 | Partly fixed. An "+ Add person" chip in the composer invites by email and adds the person to the split. Skipped the full combobox: chips plus invite cover the need. |
| 49 | Fixed. The chip reads Today / Yesterday / "30 Nov" (tested). The native date input sits invisibly on top and calls `showPicker()`. |
| 50 | Fixed. The comment composer is sticky at the bottom. The receipt is a 96px thumbnail that opens full size, with Replace and Remove beside it. The drop zone shows only when there is no receipt. |
| 51 | Fixed. The dialog title is the description (sr-only, with the serif heading in the body). Tags are flat; the group tag links to the group. Shares are sorted payer, then You, then alphabetical. |
| 52 | Fixed. The send button is an ink circle, and your own bubbles have no avatar. |
| 53 | Fixed. The currency pill and amount are centered as one unit, with the input sized to its content. Debt rows are radios with a check and show the currency code. |
| 54 | Partly fixed. A "Payment recorded" toast. Skipped the in-modal success screen: e2e expects `settle-modal` to close on save. |
| 55 | Fixed. `min-w-0` on the name, and badges wrap under it below `sm`. |
| 56 | Fixed. /friends lists friends plus people from shared groups ("not a friend yet", with Add). A non-friend's /friends/[id] page offers "Add as friend" instead of a 404. |
| 57 | Fixed. The header uses `items-center`. Remove friend moved into a ⋯ menu (Radix DropdownMenu). |
| 58 | Fixed. The chips scroll horizontally (`no-scrollbar`). The same applies to the Groups and All expenses chips. |
| 59 | Partly fixed. The actor and quoted objects are bold, the added member is named, and comments show an excerpt (tested). Skipped the unread dot: the API has no read state. |
| 60 | Fixed. Rows outside a group page add "· Group" at `sm` and up. All expenses has group filter chips. |
| 61 | Fixed. Sign out has its own centered danger card. |
| 62 | Fixed. The public 404 shows the logo and "Go home", is vertically centered, and the sun is halftone. |
| 63 | Fixed. Shimmer bars (off under reduced motion) and a `CardSkeleton` shaped like the real cards. |
