# Mobile UI audit (Expo / React Native, `apps/mobile`)

Date: 2026-12-11. Device: Android emulator (Pixel-class phone, 1080x2400, 420 dpi, gesture navigation). Dev build `dev.splitwise.app` (package since renamed to `dev.splitguys.app`).
Logged in as bob@example.com (alice was locked by the failed-login limiter), plus a freshly signed-up user for the empty states.
Light mode, dark mode and 1.3x font scale were all checked.

Screenshots are in
`/private/tmp/claude-501/-Users-manaskushwaha-Desktop-projects-Splitwise/53bc29f8-745e-411f-8ab0-039df33a5e8e/scratchpad/ui-mobile/`.
The scratchpad can be wiped, so copy that folder somewhere durable if you want to keep the evidence.
All file paths below are relative to `apps/mobile/src/`.

Severity:
- **P1**: broken or blocking. Content is hidden or unreachable, data can be lost, or the screen overlaps system UI.
- **P2**: clearly wrong or inconsistent. Hurts usability or trust.
- **P3**: polish, or a gap against `docs/product/design-system.md`.

---

## Global / shell

**1. P1: The floating tab bar sits on top of the Android gesture bar.** Screenshots: `09-empty-home-friends.png`, `20-home-friends.png`, `83-activity.png`.
The pill's bounds end at y=2367 of 2400 px, so the home indicator is drawn through the FAB. The bar uses `bottom: 12` and ignores the safe-area inset. The spec asks for 12 *from the safe area*.
Fix in `app/(tabs)/_layout.tsx`: compute `bottom: 12 + useSafeAreaInsets().bottom`. Also remove `marginHorizontal: 16`, which stacks on top of `left/right: 16` and only works today by accident.

**2. P1: Edge-to-edge screens ignore the top inset.** Screenshots: `27-friend-detail.png`, `28-friend-detail-scrolled.png`, `33-group-detail-scrolled.png`, `34-group-balances.png`.
FriendDetail and GroupDetail render a bare `FlatList` / `SectionList` with no `SafeAreaView`. When you scroll, the back and settings buttons slide under the clock and battery icons and collide with them. The status bar has no background, so list content shows through.
Fix:
- `features/friends/FriendDetailScreen.tsx`: wrap the list in `SafeAreaView edges={["top"]}`, or make the header sticky.
- `features/groups/GroupDetailScreen.tsx`: replace the hard-coded `paddingTop: 48` with `insets.top + 8`.
- In both, keep the back button in a fixed overlay header so it never scrolls away.

**3. P1: Forms do not move out of the keyboard's way.** Screenshots: `36-group-settings-keyboard.png`, `73-comment-keyboard.png`, `05-signup-keyboard.png`, `14-empty-add-expense.png`.
- The focused "Name (if they're new)" field in Group settings is fully hidden behind the keyboard.
- The comment box on Expense detail is covered while you type.
- The Sign up button is half covered.
- On Add expense, the Save footer is hidden.

`ui/Screen.tsx` has no `KeyboardAvoidingView`. Only `ui/Sheet.tsx` has one.
Fix in `ui/Screen.tsx`: wrap the content in `KeyboardAvoidingView` (`behavior={Platform.OS === "ios" ? "padding" : undefined}`). Also set `android.softwareKeyboardLayoutMode: "resize"` in `app.config`. Add `automaticallyAdjustKeyboardInsets` to the ScrollView for iOS.

**4. P1: Loading states are a bare spinner with no back button.** Screenshots: `32a-group-loading.png`, `39-new-group-created.png`, `08-empty-home.png`.
GroupDetail and FriendDetail `return <Loading />` before any layout. The spinner hugs the status bar and there is no way back except the system gesture. Every list first renders as an empty page with a spinner.
Fix: on detail screens, render the `Header` / cover first and put the loading state inside it. Replace `Loading` in `ui/States.tsx` with skeleton rows (three grey `ListRow` placeholders) for lists and the balance hero.

**5. P2: Pull-to-refresh only exists on Activity.** Screenshot: `23-home-pull.png`.
Home, Groups, Friends, Group detail and Friend detail have no `RefreshControl`, so there is no way to pull in other people's changes.
Fix: add `refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} />}`:
- in `ui/Screen.tsx`, via an `onRefresh` prop;
- in `features/groups/GroupDetailScreen.tsx`;
- in `features/friends/FriendDetailScreen.tsx`.

**6. P1: Destructive actions run with no confirmation.**
- Delete expense: `71-expense-detail.png`.
- Remove friend: `28-friend-detail-scrolled.png`.
- Leave group and Delete group: `35-group-settings.png`.
- Sign out: `13-account.png`. Tapping it logged out at once (`17-after-signout.png`).

All of these call `mutate` directly from `onPress`.
Fix: wrap each in `Alert.alert(title, msg, [{text:"Cancel"},{text:"Delete", style:"destructive", onPress}])`. Better still, add an undo toast (spec §Toast). Locations: `features/expenses/ExpenseDetailScreen.tsx`, `features/friends/FriendDetailScreen.tsx`, `features/groups/GroupSettingsScreen.tsx`, `features/account/AccountScreen.tsx`.

**7. P2: No toast or haptic feedback after successful mutations.** Screenshot: `70-group-after-save.png`.
Saving an expense, posting a comment, adding a member and recording a payment all happen silently. Nothing uses `expo-haptics`, and there is no toast component.
Fix: add a small `ui/Toast.tsx` (an ink pill above the nav, auto-dismissed after 4 s, per the spec). Call `Haptics.notificationAsync(Success)` on save and settle, and `selectionAsync` on chip and segment changes.

**8. P2: Empty states are inconsistent and have no call to action.** Screenshots: `09-empty-home-friends.png`, `11b-empty-groups.png`, `12-empty-activity.png`, `40-group-empty.png`.
There are three different treatments:
- Home: left-aligned text in a card.
- Groups: centered text in a card.
- Activity and Group expenses: bare centered text.

None of them has a button. A brand-new user on Home sees "You're all settled up." and is not told to add a friend.
Fix: give `Empty` in `ui/States.tsx` an optional illustration (spec §F, engraved art), a title, body text and an `action` button. Use it everywhere: "Add your first friend", "Create a group", "Add an expense".

**9. P2: Owe-orange text fails contrast.** Screenshots: `20-home-friends.png`, `83-activity.png`.
Measured contrast for `owe` `#E0592A`: 3.4:1 on `bg`, 3.2:1 on `oweBg`, 3.7:1 on white. All are below 4.5:1, yet the color is used for 13-px captions ("you owe ₹603.00"). `owed` on `owedBg` is 3.8:1.
Fix in `ui/theme.ts`: darken `owe` to about `#C2410C` and `owed` to about `#17784D` for text use, and keep the current values for fills.

**10. P2: Placeholder and faint text are too light.** Screenshot: `00-launch.png`.
Placeholder text "What was it for?" and "0.00" (`textFaint` `#9C978D` on `#EFECE5`) measures 2.5:1.
Fix in `ui/theme.ts`: raise `textFaint` to at least `#7D786E`.

**11. P2: Disabled primary buttons read as broken.** Screenshots: `00-launch.png`, `06-signup-error.png`, `15-empty-add-expense-nokb.png`.
The disabled state is the ink fill at 40% opacity (a muddy grey). Nothing explains why it is disabled. For example, a 5-character password just disables Sign up with no message.
Fix:
- `ui/Button.tsx`: use `bgSubtle` with `textFaint` for the disabled style.
- Forms: keep the button enabled and show inline validation on press, or show a helper line under the field ("At least 8 characters"). Do not rely on the placeholder, which disappears once the user types.

**12. P2: Tap targets are below 44 dp.**
- Filter chips and all `Chip` instances are 36 dp tall (`30-groups-list.png`, `54-split-sheet-equal.png`).
- The tab labels are 11 px.

Fix in `ui/Chip.tsx`: set `minHeight: 44`, or keep 36 visually and add `hitSlop={{top:4,bottom:4}}`.

**13. P3: Back and close buttons look different everywhere.**
- Stack screens use a 44-dp outlined white circle (`Header`).
- The Group cover uses the same circle on a pastel band.
- Dark mode turns them into black circles on the light pastel (`94-dark-group.png`).
- Sheet titles and stack titles both use `title3` Inter, while tab titles use the `title1` serif. The same "Friends" heading appears in two different type styles (`24-friends-list.png` vs `30-groups-list.png`).

Fix: decide on one rule. Suggested: serif `title1` for top-level and detail heroes, and Inter `title3` only for modal or sheet headers. Apply it in `ui/Header.tsx`.

**14. P3: Dates are raw ISO strings or US-only formats.**
- Expense detail shows "2026-12-11" (`71-expense-detail.png`).
- Rows show "12/11", which is ambiguous for INR users (`27-friend-detail.png`).
- Activity and comments show "12/11/2026, 4:07:14 PM", including seconds (`83-activity.png`, `75-comment-list.png`).

Fix: add a `formatDate` helper in `features/format.ts` using `Intl.DateTimeFormat(undefined, {day:"numeric", month:"short"})`, which gives "11 Dec". Show relative time ("2h ago") in Activity and comments. Use it in `features/expenses/ExpenseRow.tsx`, `ExpenseDetailScreen.tsx`, `Comments.tsx` and `features/activity/ActivityScreen.tsx`.

---

## Auth

**15. P2: Login and Sign up do not follow the intended hero layout.** Screenshots: `00-launch.png`, `03-signup.png`.
The content is top-aligned and the bottom ~55% of the screen is empty paper. The spec (§Auth, ref SS 12-11 10.10.02) calls for a halftone landscape in the top half, a serif headline with an italic word, and a sticky black CTA at the bottom.
Fix in `features/auth/AuthForm.tsx`: add the hero art, use `justifyContent: "flex-end"` or a sticky footer CTA, and italicize "calmly" with the serif italic.

**16. P2: The error message shifts the layout and is not tied to a field.** Screenshots: `02-login-error.png`, `07-signup-dup-email.png`.
"Invalid email or password" and "Email already registered" are inserted above the button and push it down 22 dp. The offending input gets no red border.
Fix in `features/auth/AuthForm.tsx`: reserve space for the error line, or show it as a toast. For EMAIL_TAKEN, pass an `error` prop to the email `Input`, which needs an error style in `ui/Input.tsx`.

**17. P3: The auth forms are missing affordances.**
- No show/hide password toggle.
- No "Forgot password?".
- No back arrow on Sign up; the only way back is the text link.
- The text link is accent blue (`#2F5BEA`-ish). The spec reserves accent for focus and links sparingly, and this looks like an un-styled web link.

Fix in `features/auth/AuthForm.tsx`: add an eye `IconButton` inside the password `Input`. Render the switch link as a ghost `Button` or as muted text with an underlined action word.

**18. P2: The failed-login lockout has no countdown.** Screenshot: `18-login-ratelimit.png`.
"Too many failed logins" gives no retry time, although the API sends `Retry-After`.
Fix in `features/auth/AuthForm.tsx`: read the header, show "Try again in 14 min", and disable the button until then.

---

## Home

**19. P2: The hero total ignores the other currencies.** Screenshot: `20-home-friends.png`.
TOTAL BALANCE shows "you owe ₹203.00" even though the user also owes $7.50. The hero only shows `main`. The tiles below repeat the same numbers in a 2x2 grid that never says which row is which currency.
Fix in `features/home/HomeScreen.tsx` (`Hero`):
- Show the main currency large, with a caption line "+ you owe $7.50".
- Or make the tiles one horizontal row of currency cards, each with a currency label.
- Hide tiles that are $0.00. "you are owed $0.00" is noise.

**20. P2: The settled-up empty hero is lowercase and looks like an error.** Screenshot: `09-empty-home-friends.png`.
"settled up" appears in the 40-px serif with no capital and no context.
Fix in `HomeScreen.tsx`: use "All settled up" in the display serif with a check icon. For a user with no friends at all, show onboarding instead (issue 8).

**21. P3: The "Settled up (1) · Show" toggle looks like a data row.** Screenshots: `20-home-friends.png`, `21-home-settled-shown.png`.
It is styled exactly like a friend row (bold title, muted meta) inside the same card.
Fix in `HomeScreen.tsx`: render it as a centered ghost text button with a chevron ("Show 1 settled ▾"), separated by a hairline.

**22. P3: The header icon's label does not match its icon.** Screenshot: `20-home-friends.png`.
The top-right `UserPlus` icon is labeled "Friends" (a11y) and opens the Friends *list*. The icon suggests "add friend". "Hi, Bob" is a 13-px caption, so the header reads weak next to the reference's greeting header (SS 11-17 5.43.53).
Fix in `HomeScreen.tsx`: use the `Users` icon, or label it "Add friend" and route to `/friends/add`. Make the greeting `title3`.

**23. P2: Friend balances on Home and on the Friends list disagree.** Screenshots: `20-home-friends.png` vs `24-friends-list.png`.
- Home lists Alice as "you owe ₹603.00 / you owe $7.50". The Friends list shows only "you owe ₹603.00" and drops the USD line.
- Home shows Erin; the Friends list does not (she is "invited").

Fix in `features/friends/FriendsScreen.tsx`: reuse `BalanceTrail` from `HomeScreen.tsx` (all non-zero currencies), and include invited friends with an "invited" tag.

---

## Friends

**24. P3: The search field is labeled twice and the no-results text is wrong.** Screenshot: `25-friends-search-none.png`.
- The field has both a "Search" label and a placeholder, and no magnifier icon.
- A search with no matches says "No friends yet."

Fix in `features/friends/FriendsScreen.tsx`: use a pill search input with a leading `Search` icon and no label. When the query is non-empty, show "No friends match 'zz'".

**25. P3: Invite friend is a full screen for two fields, and its wording is inconsistent.** Screenshot: `26-invite-friend.png`.
The title says "Invite friend" and the button says "Add friend".
Fix: present it as a bottom sheet (`ui/Sheet.tsx`) from the Friends screen, or at least make the wording match in `features/friends/AddFriendScreen.tsx`.

---

## Friend detail

**26. P2: Rows are misaligned with the header.** Screenshot: `27-friend-detail.png`.
The header block uses 20-dp padding (`space.xl`). Expense rows are edge-to-edge with a 16-dp inner padding, so avatars and text sit 4 dp left of the cards above, and the row backgrounds bleed to the screen edge.
Fix in `features/friends/FriendDetailScreen.tsx`: wrap the rows in a `Card` with `marginHorizontal: space.xl`, as Home does, or give the list `contentContainerStyle={{paddingHorizontal: 4}}` to match GroupDetail. Pick one pattern for both screens.

**27. P2: "Remove friend" sits at the bottom of the expense feed.** Screenshot: `28-friend-detail-scrolled.png`.
It sits directly on the gesture bar with no bottom inset, and it is a destructive action at the end of a scroll feed.
Fix: move it into a header overflow menu (⋯) and add `paddingBottom: insets.bottom + 24` to the footer in `FriendDetailScreen.tsx`.

**28. P3: The balance lines are large orange text.** Screenshot: `27-friend-detail.png`.
Two `title3` orange lines ("you owe Alice ₹603.00", "you owe Alice $7.50") compete with the serif name.
Fix in `FriendDetailScreen.tsx`: show one balance pill per currency, like the Grain status pills the spec cites, under the name.

---

## Groups list

**29. P3: Group rows lack the avatar stack and card treatment from the spec.** Screenshot: `30-groups-list.png`.
Each row is initials and "4 members". The spec (§Groups list, ref SS 11-17 5.43.53) asks for a card with a member avatar stack and a balance badge.
Fix in `features/groups/GroupsScreen.tsx`: add an overlapping `Avatar` stack (size 24) in the meta line.

**30. P3: The Groups tab duplicates Home → Groups.** Screenshots: `22-home-groups.png`, `30-groups-list.png`.
Both show the same list with the same balances.
Fix: keep the Home segment for "who owes what", and make the Groups tab richer (cover thumbnails, member stacks). Or drop the Home segment.

---

## Group detail

**31. P1: The cover is a large empty pastel block.** Screenshots: `32-group-detail.png`, `40-group-empty.png`.
The 200-dp band shows nothing but two buttons, so about a quarter of the first screen is blank lavender or mint. The cover color comes from `name.length % pastels.length`, so it ignores the group type.
Fix in `features/groups/GroupDetailScreen.tsx`: draw the halftone pattern or illustration the spec asks for, or cut the band to about 120 dp. Choose the color by group type (Trip / Home / Couple) and add a type icon.

**32. P1: In dark mode the cover stays a light pastel under light status-bar icons.** Screenshot: `94-dark-group.png`.
The clock and battery are white on a light lavender background and are nearly invisible.
Fix in `GroupDetailScreen.tsx`: use darker cover tokens in dark mode (add `pastelsDark` in `ui/theme.ts`), or render `<StatusBar style="dark" />` while the cover is visible.

**33. P2: The avatar stack has no separating ring.** Screenshot: `32-group-detail.png`.
The overlapping 32-dp pastel circles blur into one shape.
Fix: add `borderWidth: 2, borderColor: c.bg` to each stacked avatar in `GroupDetailScreen.tsx` (and in `ui/Avatar.tsx` behind a `ring` prop).

**34. P3: Balance lines are spaced too far apart.** Screenshot: `32-group-detail.png`.
The two "you owe … overall" lines are 32 dp apart (they use the `gap: space.md` meant between sections).
Fix: wrap them in one `View` with `gap: 2`, or render them as pills.

**35. P2: Settle up is enabled when the group is settled.** Screenshot: `40-group-empty.png`.
The button stays enabled while it says "You are settled up". FriendDetail disables it in the same situation.
Fix in `GroupDetailScreen.tsx`: `disabled={!nonZero(group.myBalances).length}`.

**36. P2: Suggested payments cannot be acted on.** Screenshot: `34-group-balances.png`.
They are plain text lines with no avatars and no action. The user has to go to Settle up and pick the debt again.
Fix in `features/groups/GroupBalances.tsx`: render each debt as a `ListRow` with two avatars ("A → B"). Make rows involving me pressable, opening `/settle` with the debt preselected.

**37. P3: The Simplify debts switch uses the stock teal color.** Screenshot: `34-group-balances.png`.
The default Android Switch uses teal, which is off-palette. The switch also has no explanation.
Fix in `GroupBalances.tsx`: set `trackColor={{true: c.ink}} thumbColor={c.surface}` and add a caption ("Combine debts to minimize payments").

**38. P3: The segmented control is hard to read in dark mode.** Screenshots: `94-dark-group.png`, `91-dark-home.png`.
The selected segment (`surface` `#1A1A18` on `bgSubtle` `#141413`) is almost indistinguishable from the unselected one.
Fix in `ui/Segmented.tsx`: use `surfaceRaised` plus a 1-px `borderStrong` for the selected pill in dark mode.

---

## Group settings / new group

**39. P2: You cannot remove a member or rename the group.** Screenshot: `35-group-settings.png`.
Member rows are not pressable, there is no swipe action, and the group name is not editable here.
Fix in `features/groups/GroupSettingsScreen.tsx`: make the group name an editable `Input` at the top. Add swipe-to-remove on member rows (react-native-gesture-handler `Swipeable` is already a dependency) or a trailing ⋯ menu.

**40. P3: Danger actions are mixed in with the add-member form.** Screenshot: `35-group-settings.png`.
"Leave group" and "Delete group" sit directly under "Add member", all at equal visual weight.
Fix in `GroupSettingsScreen.tsx`: move them into a separate "Danger zone" card at the bottom, with 32 dp of space above it.

**41. P3: The member chips in New group show no selection state beyond the fill.** Screenshot: `38-new-group-filled.png`.
There is no avatar and no check mark, and "you" is not shown as a member. The placeholder "Goa trip" reads like a pre-filled value.
Fix in `features/groups/NewGroupScreen.tsx`: add a leading `Avatar` (size 20) and a check icon when selected, add a fixed "You" chip, and use the placeholder "e.g. Goa trip".

---

## Add / edit expense

**42. P1: The receipt chip is clipped off-screen and nothing signals more chips.** Screenshots: `15-empty-add-expense-nokb.png`, `66-chips-scrolled.png`.
The 4th chip ("Receipt") shows only its paperclip icon at the screen edge. There is no fade or peek to suggest the row scrolls.
Fix in `features/expenses/ExpenseFormScreen.tsx`:
- Let the chips wrap (`flexWrap: "wrap"`) instead of using a horizontal ScrollView.
- Or add `contentContainerStyle={{paddingRight: 20}}` and bleed the ScrollView to the screen edges (`marginHorizontal: -20, paddingHorizontal: 20`).

**43. P2: The amount field autofocuses before the description.** Screenshots: `14-empty-add-expense.png`, `52-add-expense-filled.png`.
The cursor lands in the amount field first, so typing a description first went into the amount ("Lunch1200"). The field also accepts non-numeric input.
Fix in `ExpenseFormScreen.tsx`:
- Autofocus the description, and send `returnKeyType="next"` to the amount.
- Sanitize the amount in `onChangeText` (`/^\d*[.,]?\d*$/`).

**44. P1: Save is hidden behind the keyboard, and Close discards edits without asking.** Screenshots: `14-empty-add-expense.png`, `76-edit-expense.png`.
- The footer Save is not visible while either field is focused (issue 3).
- The spec puts Save top-right on mobile.
- Close (X) calls `router.back()` and throws away a filled form with no warning.

Fix:
- Pass a `right` slot to `Header` with a compact "Save" pill in `ExpenseFormScreen.tsx`.
- Guard Close with "Discard changes?" when the form is dirty, using `usePreventRemove` / `beforeRemove`.

**45. P2: The category tile never reflects the chosen category.** Screenshots: `65-date-sheet.png`, `71-expense-detail.png`, `27-friend-detail.png`.
After choosing "Dining out", the tile still shows the generic `Shapes` icon and the label repeats underneath as a caption. Every expense row uses the same `Receipt` glyph, so lists are a wall of identical icons.
Fix: add an icon per category in `@repo/core` `CATEGORIES`, or a map in `features/expenses/ExpenseRow.tsx`. Use it in `ExpenseFormScreen.tsx` (and drop the caption), in `ExpenseRow.tsx`, and in `ExpenseDetailScreen.tsx`. Give it a tinted background per category group.

**46. P2: The "With you and:" chip does not name the group.** Screenshot: `52-add-expense-filled.png`.
It reads "Group · 4 people". On Edit the chip looks pressable but does nothing (`76-edit-expense.png`).
Fix in `ExpenseFormScreen.tsx`: show the group name ("Goa Trip · 4"). In edit mode, render it as plain text or pass `disabled` to `Chip` with a muted style.

**47. P2: The With sheet is empty for new users.** Screenshot: `16-with-picker-empty.png`.
It shows only the "GROUP" and "FRIENDS (NO GROUP)" headings with nothing under them.
Fix in `features/expenses/PickerSheets.tsx` (`WithSheet`): hide empty sections, and add "Add a friend" and "Create group" actions.

**48. P2: The split mode labels are cryptic.** Screenshots: `54-split-sheet-equal.png`, `55-split-exact.png`.
The segments are "=", "1.23", "%", "shares", "+/−". "1.23" is not understandable, and the icons have no accessible labels.
Fix in `features/expenses/SplitSheet.tsx`: use labels like "Equal · Exact · % · Shares · Adjust", or icons with `accessibilityLabel`. The title already changes ("Split by amounts"), so keep that.

**49. P2: Split rows repeat the currency label and are misaligned.** Screenshots: `55-split-exact.png`, `59-split-shares.png`, `60-split-adjust.png`.
- Every row repeats an "INR" or "shares" label above its input, and the name is vertically centered against label plus input, so it floats.
- Shares default to empty "0" instead of 1 each.
- Percent and shares modes do not show each person's computed amount.

Fix in `SplitSheet.tsx`:
- Drop the per-row label and put the unit in the input as a suffix.
- Align the rows with `alignItems: "center"`.
- Default shares to 1.
- Show the computed ₹ amount as trailing muted text.
- Add an avatar per person.

**50. P3: The payer and split sheets use different layouts.** Screenshots: `61-payer-sheet.png`, `62-payer-multi.png` vs `55-split-exact.png`.
Multi-payer stacks full-width inputs with a label above each; the split sheet puts the name on the left and the input on the right. The spec asks for a radio list with avatars.
Fix in `features/expenses/PayerSheet.tsx`: reuse the split-row layout (avatar, name, trailing input) and use a radio list for the single payer.

**51. P2: Validation errors use the wrong color and place.** Screenshot: `57-form-split-error.png`.
"Amounts must add up to the total" is shown in `owe` orange under Notes, far from the split chip that caused it.
Fix in `ExpenseFormScreen.tsx`: use `danger`, place it under the chip row, and tint the "Split by amounts" chip red.

**52. P2: The date picker is a free-text field.** Screenshot: `65-date-sheet.png`.
It is a `YYYY-MM-DD` text input plus "Today" and "Yesterday" chips.
Fix in `features/expenses/PickerSheets.tsx` (`DateSheet`): use `@react-native-community/datetimepicker` (inline calendar on iOS, dialog on Android). Keep the quick chips.

**53. P3: The currency sheet has no search, names or recent items.** Screenshot: `63-currency-sheet.png`.
Chips like "CHF CHF", "AED AED" and "NOK NOK" repeat the code. Choosing a currency needs an extra Done tap, while the category sheet closes on tap, which is inconsistent.
Fix in `PickerSheets.tsx` (`CurrencySheet`): add a search field and a list with code, name and symbol, pin recent and group currencies at the top, and close on select.

**54. P3: The receipt button only opens the photo library.** Screenshot: `67-receipt-picker.png`.
There is no camera option, which is the main use for a receipt.
Fix in `features/expenses/receipt.ts`: offer an action sheet with "Take photo" (`launchCameraAsync`) and "Choose from library". Show a thumbnail in the chip instead of "Receipt ✓".

**55. P3: Sheets have no drag-to-dismiss and every one has a Done button.**
The `ui/Sheet.tsx` grabber is decorative. There are no detents and the sheets cannot be swiped away. The spec suggests `@gorhom/bottom-sheet`.
Fix: adopt `@gorhom/bottom-sheet` (reanimated and gesture-handler are already installed). Close single-select sheets on tap and keep Done only for multi-input sheets.

---

## Expense detail and comments

**56. P2: The total amount is painted green.** Screenshot: `71-expense-detail.png`.
"₹1,200.00" is the expense total, not a balance, but it uses the `owed` green. The `Amount` component colors any positive number that way.
Fix in `features/expenses/ExpenseDetailScreen.tsx`: render the total in `text`, and add a "you lent ₹900" pill below it in the semantic color.

**57. P2: The meta chips look tappable but do nothing.** Screenshot: `71-expense-detail.png`.
The Date, Category and Currency chips have `onPress={() => {}}`.
Fix in `ExpenseDetailScreen.tsx`: render them as non-pressable pills (a `Pill` variant without `accessibilityRole="button"`), or make them open the edit form at that field.

**58. P2: Delete sits between the data and the comments.** Screenshot: `72-expense-detail-comments.png`.
"Delete expense" is mid-page, above the comments, and Comments are below the fold.
Fix: move Delete into the header (trash `IconButton` next to Edit, with a confirmation). Pin the comment composer to the bottom as a sticky input bar (Recline ref 10.14.53) in `features/expenses/Comments.tsx`.

**59. P3: "You" is drawn as "Y" in a different color.** Screenshot: `71-expense-detail.png`.
The detail screen builds the avatar from the display string "You", so Bob appears as "Y" in a different pastel from his "B" avatar elsewhere.
Fix in `ExpenseDetailScreen.tsx`: pass the real user name to `Avatar` and keep "You" only as the title.

**60. P3: Comment bubbles repeat my own name and the timestamp includes seconds; delete is hidden.** Screenshot: `75-comment-list.png`.
My own bubble shows "Bob · 12/11/2026, 4:07:14 PM", and the only way to delete is a long press, which nobody will find.
Fix in `Comments.tsx`: drop the name on my own bubbles, use a relative time under the bubble, and offer delete through long-press `ActionSheet` plus a visible hint, or a swipe action.

---

## Settle up

**61. P2: The selected debt is marked only by the word "Selected".** Screenshot: `81-settle-selected.png`.
There is no avatar, radio, check or color. The rows also do not show direction visually (who pays whom).
Fix in `features/settle/SettleScreen.tsx`:
- Use a radio or check plus a `bgSubtle` highlight.
- Show "A → B" avatars.
- Color "You owe" or "owes you" with the semantic tokens.

**62. P3: The payment amount is a small form input.** Screenshot: `81-settle-selected.png`.
The spec (Grain ref 10.12.33) has a big serif amount with a currency pill and a from → to card. There is no date or note field.
Fix in `SettleScreen.tsx`: reuse the composer-card amount style from `ExpenseFormScreen.tsx` and add a date chip.

---

## Activity

**63. P2: Activity rows truncate and wrap badly.** Screenshots: `83-activity.png`, `84-activity-bottom.png`.
- Timestamps cut off ("12/11/2026, 4:06:07 P...").
- Titles break mid-phrase ("Alice added / "Scuba"") because the trailing amount column takes up to about 40% of the width.
- A grey scroll indicator is visible over the content.

Fix in `features/activity/ActivityScreen.tsx`:
- Move the amount under the title as the meta line, or cap the trailing width at about 30%.
- Use relative time (issue 14).
- Group rows under day headers ("Today", "Yesterday").
- Set `showsVerticalScrollIndicator={false}`.

**64. P3: Activity rows have no group context or type icon.** Screenshot: `83-activity.png`.
Rows do not say which group they belong to. "You commented" and "You added" look identical.
Fix in `ActivityScreen.tsx`: add a small type badge on the avatar (comment, expense or payment icon) and append " · Goa Trip" to the meta line.

---

## Account

**65. P3: Account is thin and its rows lack affordances.** Screenshots: `13-account.png`, `86-account-editing.png`.
- The Default currency row has no chevron.
- The "Save name" button pops in and shifts the layout.
- There is no theme setting, notifications, about/version, or delete account.
- Sign out is a lone red text button with no confirmation (issue 6).

Fix in `features/account/AccountScreen.tsx`:
- Group the settings rows into a `Card` with trailing `ChevronRight`.
- Save the name on blur or submit instead of with a separate button.
- Add Appearance (System / Light / Dark) and a version footer.

---

## Notes

- The dark mode palette is otherwise coherent (`91-dark-home.png`, `92-dark-add-expense.png`).
- At 1.3x font scale nothing overflowed badly, but the chip row hides even more (`97-fontscale-add-expense.png`).
- List performance: lists use `FlatList` and `SectionList` with `onEndReached` pagination, which is fine. Home and Friends render rows inside a `ScrollView` `Card` with no virtualization. That is acceptable at current sizes; switch to `FlatList` if friend counts grow past about 100.
- Test data created during the audit:
  - group "Audit Empty" (Bob + Carol);
  - expense "Lunch" ₹1,200 in Goa Trip, with one comment;
  - user `zed13895@example.com`.

---

## Resolution

Fixed on 2026-12-11 in `apps/mobile/src/**` only. No dependency or `app.config.ts` changes.
I checked the result on the emulator in light mode, dark mode and with the keyboard open.
Gate: mobile `bun run test` passes (56 tests), `tsc` is clean and check-size passes.
`e2e:android` passes once smoke.ts gets the one change below (sign-out now asks for confirmation).

**Required smoke.ts change:** add `await tap("confirm-ok");` after **both** `await tap("account-signout");` lines (in the launch step and in the sign-out step).
The confirm modal exposes `confirm-dialog`, `confirm-cancel` and `confirm-ok`.

New shared pieces:
- `ui/Confirm.tsx` (`useConfirm`): the confirmation modal.
- `ui/Toast.tsx` (`toast()` plus `<ToastHost/>` in the root layout).
- `ui/Halftone.tsx`: halftone art drawn with react-native-svg.
- `features/dates.ts`: date formatting.
- `features/expenses/formState.ts`: add-expense form helpers.
- `features/expenses/CategoryTile.tsx`: category icon tile.
- `features/expenses/DateSheet.tsx`: date picker sheet.
- `features/groups/GroupCover.tsx`: group cover band.
- `features/shared/BalanceTrail.tsx`: per-currency balance lines and pills.

| # | Status |
|---|---|
| 1 | Fixed. The tab bar sits at `bottom: 12 + insets.bottom`. The navigator overrides `left/right`, so the 16-dp side inset is kept as `marginHorizontal` and `left/right` were dropped. |
| 2 | Fixed. Friend detail has a fixed header inside a top safe area. Group detail has a cover-colored status strip and floating back/settings buttons that never scroll. |
| 3 | Fixed. `Screen` wraps its content in `KeyboardAvoidingView`; with that alone, Android edge-to-edge resizes correctly, so no config change was needed. The comment composer is pinned as a footer. Save moved to the header. |
| 4 | Fixed. Detail screens draw their header or cover first. `Loading` now shows skeleton rows. |
| 5 | Fixed. Pull-to-refresh on Home, Groups, Friends, Group detail and Friend detail. |
| 6 | Fixed. In-app confirmation for deleting an expense (plus an Undo toast), removing a friend, leaving or deleting a group, removing a member, deleting a comment and signing out. |
| 7 | Partly fixed. Toasts now confirm expense save, payment, member add, friend add, group create/rename/delete and name change. Haptics skipped: `expo-haptics` is not installed (needs a dependency). |
| 8 | Fixed. One `Empty` treatment (halftone art, serif title, body text, action pill) on Home, Groups, Friends, Activity, Group expenses and Friend detail. |
| 9 | Fixed. Light `owe` is now `#BA3E0B` and `owed` is `#17784D`, both at least 4.5:1 on paper and on their fills. |
| 10 | Fixed. `textFaint` is now `#767167` in light and `#8A857C` in dark. |
| 11 | Fixed. Disabled buttons use a `bgSubtle` fill with `textFaint` text. Signup shows "Password needs at least 8 characters (n/8)" above the sticky CTA. |
| 12 | Fixed. Chips keep a 36-dp look with `hitSlop` to 44 dp. Tab labels are 12 px. |
| 13 | Fixed. One `Header` rule: modals get a centered Inter title, stack pages get a serif `title1`. Dark covers fix the black-circle look. |
| 14 | Fixed. "11 Dec" dates everywhere, and relative time in Activity and comments (`features/dates.ts`, TDD). |
| 15 | Fixed. Halftone hero, "Split it, *calmly.*" in the serif italic, sticky CTA. Apple/Google pills are N/A: there is no social auth. |
| 16 | Fixed. Errors attach to the field with a red border (EMAIL_TAKEN on email, others on password). The CTA is sticky, so nothing shifts. |
| 17 | Partly fixed. Added the show/hide eye, the Sign up back arrow and a muted link with an underlined action word. "Forgot password" skipped: there is no reset API. |
| 18 | Fixed. RATE_LIMITED shows "Try again in N min" from `retryAfterSec` and disables submit until then. |
| 19 | Fixed. Main currency is large with "+ you owe $7.50" lines under it. Tiles are non-zero only and labelled with their currency. |
| 20 | Fixed. "All settled up" with a check icon. Users with no friends see onboarding. |
| 21 | Fixed. Centered "Show N settled ⌄" toggle above a hairline. |
| 22 | Fixed. `Users` icon labelled "Friends". The greeting is `title3`. |
| 23 | Fixed. Friends reuses `BalanceTrail` (all currencies) and tags invited friends. Erin is a group co-member, not a friend: the API lists friendships only, so the Friends list correctly omits her. |
| 24 | Fixed. Pill search with an icon and no visible label. Shows "No friends match …" for an empty search. |
| 25 | Fixed (wording, now "Add friend" everywhere, with a sticky CTA). Turning it into a sheet skipped: low value. |
| 26 | Fixed. Both detail lists use the same 4-dp inset, so rows align with the header. |
| 27 | Fixed. Remove friend is a header icon with a confirmation. There is no feed footer any more. |
| 28 | Fixed. One balance pill per currency. |
| 29 | Fixed. Avatar stack under each group row. |
| 30 | Skipped: product decision. The Groups tab is now richer (stacks), and the Home segment stays for "who owes what". |
| 31 | Fixed. 150-dp band with halftone hills, color and icon chosen by group type. |
| 32 | Fixed. `usePastels()` uses dark cover tokens, so the status-bar icons stay legible. |
| 33 | Fixed. `Avatar ring` and `AvatarStack`. |
| 34 | Fixed. Balances render as a wrapped pill row. |
| 35 | Fixed. Settle up is disabled when there is no balance. |
| 36 | Fixed. Suggested payments are rows with A → B avatars. Rows involving me open Settle with that debt preselected (`pickDebt`, TDD). |
| 37 | Fixed. Ink track color and a caption. |
| 38 | Fixed. Selected segment uses `surfaceRaised` with a `borderStrong` hairline. |
| 39 | Fixed. Group name is editable inline (saved on blur or submit). Each member row has a remove ✕ with a confirmation (no swipe). |
| 40 | Fixed. A "Danger zone" card at the bottom. |
| 41 | Fixed. Avatar or check icon in each chip, a fixed "You" chip, and the placeholder "e.g. Goa trip". |
| 42 | Fixed. The chip row wraps. |
| 43 | Fixed. Description is autofocused. The amount input is sanitized (`sanitizeAmount`, TDD; "," becomes "."). |
| 44 | Fixed. Save pill in the header. Leaving a dirty form asks "Discard changes?" (`usePreventRemove` with `isDirty`, TDD). |
| 45 | Fixed. Icon per category on a tile tinted by category group, used in the form (caption dropped), rows and detail. |
| 46 | Fixed. The chip reads "Goa Trip · 4". In edit mode it is a static pill. |
| 47 | Fixed. Empty sections are hidden, and the sheet offers "Add a friend" and "Create group". |
| 48 | Fixed. Segments read "Equal · Exact · % · Shares · Adjust", with a11y labels. |
| 49 | Fixed. Rows show avatar, name, computed amount and an input with a unit suffix. Shares default to 1 (`switchSplit`, `splitPreview`, TDD). |
| 50 | Fixed. Payer sheet is a radio list (closes on pick). Multi-payer uses the split-row layout. |
| 51 | Fixed. The error uses `danger`, sits under the chip row, and the split chip turns red. |
| 52 | Fixed. Month calendar grid with Today and Yesterday chips (`monthGrid`, TDD). Built in, no datetimepicker dependency. |
| 53 | Partly fixed. Added search, a list with code, name and symbol, the current currency pinned first, and close on select. Recent currencies skipped: needs persisted storage. |
| 54 | Fixed. Chooser for "Take photo" or "Choose from library". The chip shows a thumbnail. |
| 55 | Partly fixed. Single-select sheets close on tap and have no Done. Drag-to-dismiss and detents skipped: needs `@gorhom/bottom-sheet` (not installed). |
| 56 | Fixed. The total uses `text`, with a semantic "you lent …" pill. |
| 57 | Fixed. Static pills (`Chip` without `onPress` has no button role). |
| 58 | Fixed. Delete moved to a header trash icon with a confirmation. The comment composer is sticky. |
| 59 | Fixed. Avatars use real names on expense detail and settle. |
| 60 | Fixed. Own bubbles drop the name. Relative time sits under each bubble. A visible hint explains long-press delete, which now asks for confirmation. |
| 61 | Fixed. Radio and check, `bgSubtle` highlight, A → B avatars, "you pay" / "you receive". |
| 62 | Fixed. Big serif amount, currency pill, from → to card and a date chip. |
| 63 | Fixed. The amount moved into the meta line, with relative time, day headers and no scroll indicator. |
| 64 | Fixed. Type badge on the avatar and the group name in the meta line. |
| 65 | Fixed. Chevron rows, name saved on blur, an Appearance control (System, Light, Dark; session-only) and a version footer. Notifications and delete account skipped: no API. |
