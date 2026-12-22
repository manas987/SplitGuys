# m-tab-add: mobile (tabs)/add, tab layout, TabBar, "+"

The expense form that "+" opens is covered by m-expense-new.md; here it was read only as far as these findings need it. Nothing was run on a device.

### [low] After a deep link to /add, saving leaves the form stuck on screen
- Where: apps/mobile/src/app/(tabs)/add.tsx:5; apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:105, :108, :112, :121
- Trigger: cold start from `splitguys://add` (or `splitguys://expenses/new`) while signed in, then fill the form and tap Save. `<Redirect>` replaces `(tabs)` with the form, no `anchor`/`unstable_settings` keeps tabs underneath, and save calls a bare `router.back()`.
- Impact: the expense is saved and the toast shows, but the form stays; `sent.current` is now true, so Save does nothing. The X button still works because Header falls back to `router.replace("/")` (apps/mobile/src/ui/Header.tsx:10).
- Confidence: medium (traced in code; needs a deep link, not a normal in-app path)
- Fix idea: in the form, use `router.canGoBack() ? router.back() : router.replace("/")`, as Header does.

### [low] Double tap on "+" can stack two expense forms
- Where: apps/mobile/src/ui/TabBar.tsx:27
- Trigger: tap "+" twice before the modal covers it; each press calls `router.push("/expenses/new")` with no guard.
- Impact: two form modals; after saving or closing the top one, a second empty form is still there.
- Confidence: medium
- Fix idea: use `router.navigate("/expenses/new")` instead of `push`.

## Checked, no finding
Tab layout options; TabBar light/dark colours and safe-area offset; toast offset against the bar (insets + 92 vs bar top insets + 76);
bottom clearance on Home, Groups, Activity and Account (100-120 px of padding); accessibility roles and labels on tabs and "+";
signed-in guard in the root layout.

Not counted: apps/mobile/src/app/(tabs)/add.tsx:3 and docs/mobile/screens.md:15 say the FAB intercepts `tabPress`; it actually uses its own `onPress`. Behaviour is the same.
