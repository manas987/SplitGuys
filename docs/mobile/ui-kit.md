# Mobile UI kit

> Every component in `apps/mobile/src/ui` with its props. Import from `@/ui` (`ui/index.ts`). Last verified against code: 2026-12-22.

## Files
| Path | Exports | Props |
|---|---|---|
| `ui/Text.tsx` | `Text` | `TextProps & {variant?: TypeVariant = "body", color?: keyof Colors = "text"}` |
| `ui/Button.tsx` | `Button` | `{label, onPress, testID, variant?: "primary"\|"secondary"\|"ghost"\|"danger", size?: "md"\|"sm", disabled?, loading?, arrow?}`: spring press (`Press`); `arrow` adds a trailing circle arrow |
| `ui/Press.tsx` | `Press` | Pressable that springs to `to` (default 0.96) on the UI thread; used by Button, Chip, IconButton, TabBar |
| `ui/TabBar.tsx` | `TabBar` | floating pill, icons only, active icon full strength, others dimmed (no circle); light = white bar + black +, dark = near-black bar + white +; the `add` route is a bigger + circle that pushes `/expenses/new` |
| `ui/Card.tsx` | `Card` | `{children, style?, testID?}` |
| `ui/Chip.tsx` | `Chip` | `{label, onPress?, testID, selected?, icon?, error?}` |
| `ui/Input.tsx` | `Input` | `TextInputProps & {label, testID, error?, hint?, hideLabel?, leading?, trailing?}` |
| `ui/ListRow.tsx` | `ListRow` | `{title, titleLines? = 1, meta?, below?, leading?, trailing?, onPress?, onLongPress?, selected?, testID}` |
| `ui/Header.tsx` | `Header`, `IconButton` | Header `{title?, right?, close?, testID? = "header-back", onBack?}`; IconButton `{onPress, testID, label, children}` |
| `ui/Screen.tsx` | `Screen` | `{children, testID?, scroll? = true, footer?, refresh?: {refreshing, onRefresh}}`; safe area + KeyboardAvoidingView; `scroll={false}` when the child scrolls |
| `ui/Segmented.tsx` | `Segmented<T>` | `{options: {value, label, a11y?}[], value, onChange, testID}` |
| `ui/Sheet.tsx` | `Sheet` | `{visible, title, onClose, children, footer?, testID, done? = true}` bottom sheet modal on `surfaceRaised` + `scrim` |
| `ui/ActionSheet.tsx` | `actionSheet({title, message?, options, onCancel?})`, `ActionSheetHost` | themed replacement for `Alert.alert` with choices, callable outside React (receipt/cover picker, camera-permission prompt); host mounted once in `_layout.tsx`; testIDs `action-sheet-<i>`, `action-sheet-cancel` |
| `ui/Confirm.tsx` | `useConfirm()` | returns `[element, ask({title, message?, confirmLabel, onConfirm})]`; render `element`; testIDs `confirm-dialog`, `confirm-cancel`, `confirm-ok` |
| `ui/States.tsx` | `Loading`, `ErrorState`, `Empty` | Loading `{rows? = 3}`; ErrorState `{message, onRetry?}`; Empty `{text, title?, action?, secondary?, testID? = "empty"}` |
| `ui/SwipeToDelete.tsx` | `SwipeToDelete` | `{onDelete, enabled? = true, testID, children}` |
| `ui/Avatar.tsx` | `Avatar`, `AvatarStack` | Avatar `{id, name, size? = 40, square?, ring?}`; AvatarStack `{users, size? = 24, max? = 5}` |
| `ui/Amount.tsx` | `Amount` | `{minor: bigint\|string, currencyCode, variant? = "bodyStrong", testID?}`; tone colour by sign |
| `ui/amountFormat.ts` | `amountTone`, `amountText`, `AmountTone` | sign → owed/owe/settled; absolute formatted amount (core `formatMoney`) |
| `ui/Halftone.tsx`, `halftonePath.ts` | `Halftone` | `{height, opacity? = 0.85, color?}` dotted hills (SVG path builder) |
| `ui/Toast.tsx` | `toast(message, action?)`, `ToastHost` | one toast at a time; `ToastHost` mounted once in `_layout.tsx` |
| `ui/SyncStatus.tsx` | `OfflineBanner`, `PendingWrites`, `PendingWritesView` | offline banner; queued comments list (`{only?: {groupId?, friendId?}}`) |
| `ui/haptics.ts` | `haptic` | `select`, `tap`, `success`, `warn` |
| `ui/theme.ts` | `useColors`, `usePastels`, `fonts`, `type`, `space`, `radius`, `pastels`, `Colors`, `TypeVariant` | light/dark tokens |

## How it works
- Colours come from `useColors()` (light/dark by system scheme). Tokens: `bg`, `bgSubtle`, `surface`, `surfaceRaised`, `border`, `borderStrong`, `text`, `textMuted`, `textFaint`, `ink`, `onInk`, `owed`, `owedBg`, `owe`, `oweBg`, `settled`, `accent`, `danger`, `warningBg`.
- Type scale `type.*`: display 40, title1 28, title2 20, title3 17, body 15, bodyStrong, caption 13, micro 11 uppercase.
- Spacing `space` xs 4 … section 32; `radius` sm 8, md 14, lg 24, xl 32, full.
- Fonts: `fonts.display` Bricolage Grotesque 600 (headings), `fonts.dots` Doto 900 (dot-matrix; the `money` type variant for hero amounts and the Home greeting name), Inter for body. `<Text variant="money">` sets `.` and `,` in the display face because Doto draws them as crosses. Amount inputs stay `display`.
- `CardList` rows and Home sections enter with a staggered `FadeInDown` spring.

## Rules and invariants
- Every interactive kit component takes a required `testID` (used by `e2e/smoke.ts`).
- Amount colour shows direction; text shows the absolute value and callers add words ("you owe").
- Theme values must match web `globals.css` and `docs/product/design-system.md` by hand.

## Tests
`ui/amountFormat.test.ts`, `ui/halftonePath.test.ts`.

## Gotchas
- Small chips and checkboxes reach 44 px with `hitSlop`; the swipe trash icon uses `c.bg` on danger (reads in both modes).
- Toasts stack like web (core `pushToast`): Undo toasts stay 8 s and aren't replaced.
- `CardList`: virtualized rows styled as one card (Friends, Groups).

## Known issues
None.
