# x-mobile-ui-kit: apps/mobile/src/ui and src/app/_layout.tsx (paths below are under apps/mobile/src unless noted)

### [medium] Tapping the already-selected split mode wipes every entered split value
- Where: ui/Segmented.tsx:22 (calls onChange even when the value is unchanged); features/expenses/SplitSheet.tsx:33; packages/core/src/expenseForm.ts:223-225
- Trigger: add or edit an expense, open Split, choose Exact/Percent/Shares/Adjustment, type values, tap that same tab again.
- Impact: `switchSplit` resets `values` to `{}` (shares: all back to "1"). Typed amounts are lost with no warning; editing a shares expense and saving afterwards can store an equal split.
- Confidence: high
- Fix idea: in Segmented, call `onChange` only when `o.value !== value`.

### [low] Toasts are hidden behind the keyboard
- Where: ui/Toast.tsx:37 (fixed `bottom: insets.bottom + 92`, no keyboard offset; app is edge-to-edge so the window does not resize)
- Trigger: go offline, open an expense, type a comment, press send with the keyboard up (features/expenses/Comments.tsx:55). Also "New code sent" while the code field is focused (features/auth/AuthForm.tsx:47).
- Impact: the only feedback is drawn under the keyboard and expires after 4 s; send looks like it does nothing.
- Confidence: medium (traced from layout, not run on a device)
- Fix idea: add the keyboard height (Keyboard listeners) to the toast's bottom offset.

### [low] A join code that was already opened is never consumed, so it re-opens later or twice
- Where: app/_layout.tsx:41-45; app/+native-intent.tsx:6; state/pendingJoin.ts:8
- Trigger: (a) while signed in, open an invite link (the router shows the join screen), later sign out and sign in again, possibly as another person. (b) Cold-start a signed-in app from an invite link: the code is remembered, then `status` becomes signedIn and the effect pushes it on top of the deep-linked screen.
- Impact: (a) the old invite screen pops up after login; (b) two identical join screens, Back appears not to work.
- Confidence: high for (a), medium for (b)
- Fix idea: call `takeJoin()` when the join screen mounts while signed in (or only remember the code when there is no session).

### [low] Toasts are probably not announced by TalkBack
- Where: ui/Toast.tsx:35-39 (host returns null when empty, so the `accessibilityLiveRegion` view is mounted together with its text)
- Trigger: TalkBack on, any action that only confirms by toast (e.g. "Saved offline", "Expense deleted" with Undo).
- Impact: Android announces changes inside an existing live region, not reliably a newly inserted one; screen reader users miss the message and the Undo.
- Confidence: low
- Fix idea: keep the wrapper mounted with the live region on it.

### [low] Static chips and rows are announced as "disabled"
- Where: ui/Chip.tsx:19 (`disabled={!onPress}`), ui/ListRow.tsx:15
- Trigger: TalkBack on an informational pill, e.g. date/category/currency on expense detail (features/expenses/ExpenseDetailScreen.tsx:58-60), or a non-tappable row.
- Impact: plain information is read as a disabled control.
- Confidence: medium
- Fix idea: render a plain View when there is no handler.

## Checked, nothing found
theme tokens light/dark and runtime switching; Android back on Sheet/Confirm/ActionSheet; safe areas (Screen, Sheet, TabBar); Toast timer and ActionSheet host cleanup; every app route is inside a Stack.Protected guard; previous user's cache/queued writes on a different sign-in (handled by `signedIn` in api-client mutations.ts).
