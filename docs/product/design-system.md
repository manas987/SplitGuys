# Design System

Style references live in `~/Desktop/ui references/`. All filenames below are
relative to that folder. "SS" = "Screenshot", so `SS 12-11 10.07.48` means
`Screenshot 2026-12-11 at 10.07.48 AM.png`.

## 1. What the references show

**None of the references are Splitwise screens.** There are no expense
apps in the folder at all. It's a mood board. The newest batch (12-11) is
mostly landing-page heroes. The older batches (10-23 to 11-18) are mostly
mobile travel apps and a few dashboards. So the product UX comes from
Splitwise itself (see `docs/product/splitwise-features.md`), and the folder gives us
the *visual language*.

### Groups

| Group | Files | What to take |
|---|---|---|
| A. Warm paper + serif hero (the core aesthetic) | SS 12-11 10.07.32 (Roamfield), 10.07.38 (Ringfall), 10.07.48 (Caravan), 10.07.53 (Stillpage), 10.07.58 (Askify), 10.08.17 (Patent), 10.08.45 (Tsuki), 10.09.17 (Meadow), 10.09.38 (MintWave), 10.10.21 (MoundIQ), SS 10-23 1.43.35/1.43.47 AM (Bharat Digital) | Off-white paper backgrounds, big serif display type, sans body, black pill CTAs, floating pill nav, halftone nature illustrations |
| B. Composer / input cards | SS 12-11 10.08.07 (Kora), 10.08.12 (Pigment), 10.09.10 (Pixie), 10.09.17 (Meadow), 10.07.58 (Askify), 10.10.50 (Kurage cards) | A big white rounded card with a text field, a row of chip controls and a round submit button. Our **Add expense** model |
| C. Dark mode mood | SS 12-11 10.07.43 (Konversion), 10.08.02 (Lancer), 10.08.21 (Atalent), 10.08.50 (Stardust), 10.08.56 (Arbor.ai), SS 11-08 8.38.26 (Wanderlust footer) | Near-black backgrounds, warm white text, white pill CTAs, thin hairline grids |
| D. Fintech / product UI | SS 12-11 10.10.36 (Aurelia wallet), 10.12.33 (Grain payments), 10.14.53 (Recline inbox), 10.13.40 and 10.13.44 (glass Activity app), SS 11-12 8.41.14 (chart cards), 8.42.32 (HR dashboard), SS 11-17 2.05.37 AM (pipeline stat tiles) | Balance hero numbers, currency rows with flags, status pills, three-pane inbox list, stat tiles |
| E. Mobile app patterns | SS 11-16 4.46.14/4.46.34/4.46.53, SS 11-17 5.42.44 to 5.44.34, SS 11-08 8.36.46 (Serenity mobile), SS 12-11 10.10.02 (language-picker onboarding) | Greeting header, chip filter rows, floating pill bottom nav, detail sheets that overlap a hero image, full-width bottom CTA |
| F. Footers / illustration | `@ TWENIFOR.jpg`, `HU1jo00W0AAaci-.jpg`, `HUzagDzaoAAq8Ac.jpg`, SS 12-11 10.11.24 (nubo) | Engraved / pixel scenery for marketing footers and empty states |
| G. Misc / low relevance | SS 10-23 1.40.32/1.40.39 PM (Sensorium), SS 10-29 2.45.33 AM (koi), SS 11-08 8.31.41, 8.35.26, 8.36.18, 8.38.02-8.38.16, 9.07.17 (villa sites), SS 11-16 2.15.42 PM, SS 11-17 5.44.34 PM, SS 11-18 3.04.43 PM (Zepto), SS 12-11 10.09.47, 10.09.53 (Helvetica sidebar), 10.11.33, 10.12.09, 10.12.50 | General mood only. 10.09.53 is useful for a quiet desktop sidebar. 10.13.09 and 10.14.37 are tiny fragments (26x46, 2x2) with nothing in them |

### The direction in one line

**Paper ledger:** a warm off-white canvas, ink-black type and pill buttons, a
serif for the numbers and headings that matter, and green/orange used *only*
for money direction. Dark mode is warm near-black with the same structure (mobile: neutral near-black, white text, dark primary fills; the tab bar stays dark).

What makes the references work is that each one is *specific*: a real scene
(camels, a lone tree, riders) or the real product UI with real numbers. Copying
their surface (paper, serif, pill nav, generic dotted hills) without that is
what makes a page look generated. So:

- **Show the product, not decoration.** The landing hero is the app's own
  `ExpenseRow` over sample data, with every number computed by `@repo/core`.
- **Art only on sign-in and 404.** The halftone `Landscape` appears nowhere else:
  not in empty states, not behind cards.

### Copy rules

- Say what happens. No mood words ("calm", "quiet", "tidy") and no filler
  slogans ("No ads, ever.", "Thanks for splitting with us.").
- No long dashes in UI strings: use a full stop or a colon.
- Never promise what the app doesn't do (e.g. invite emails don't exist).
- Titles and empty-state headings have no trailing full stop. Say "Sign in",
  never "Log in".
- One primary CTA per screen; don't add a second button with the same target.
- `apps/web/src/copy.test.ts` and `apps/mobile/src/copy.test.ts` enforce the
  checkable parts.

---

## 2. Tokens

### 2.1 Color

Neutrals are warm, never pure gray. Use the semantic names in code. The
light/dark values sit behind them.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F7F5F0` (mobile: `#FFFFFF`) | `#0C0C0B` (mobile: `#0B0B0B`) | App canvas (web: paper; mobile: pure white since 2026-12-22) |
| `bg-subtle` | `#EFECE5` (mobile: `#F4F4F5`) | `#141413` | Sidebar, grouped-list background, input fill |
| `surface` | `#FFFFFF` | `#1A1A18` | Cards, sheets, modals |
| `surface-raised` | `#FFFFFF` | `#22221F` | Popovers, menus |
| `border` | `#E4E0D7` (mobile: `#E6E6E8`) | `#2A2A27` | Hairlines, card borders |
| `border-strong` | `#CFCAC0` (mobile: `#D1D1D6`) | `#3A3A36` | Input borders, focus base |
| `text` | `#141413` | `#F3F0E8` (mobile: `#FFFFFF`) | Primary text |
| `text-muted` | `#6B675F` | `#A39F96` | Secondary text, meta |
| `text-faint` | `#9C978D` | `#6E6A63` | Placeholders, disabled |
| `ink` | `#141413` | `#F3F0E8` (mobile: `#333333`, white label; no cream) | Primary button background |
| `on-ink` | `#FFFFFF` | `#141413` | Text on primary button |
| `sel` / `on-sel` (mobile) | `#141413` / `#FFFFFF` | `#FFFFFF` / `#0B0B0B` | Checked marks: checkbox, radio, picked date, switch track, selected-chip outline. Dark `ink` sits too close to the borders for these |
| `scrim` (mobile) | `rgba(20,20,19,.4)` | `rgba(0,0,0,.7)` | Backdrop behind sheets and dialogs; these sit on `surface-raised` with a 1px `border` |
| `owed` (you get back) | `#1F8A5B` | `#4CC38A` | Positive balances |
| `owed-bg` | `#E3F3EA` | `#12301F` | Positive badge fill |
| `owe` (you owe) | `#E0592A` | `#FF7A4D` | Negative balances (Ringfall/Stillpage orange) |
| `owe-bg` | `#FCEAE1` | `#3A1C10` | Negative badge fill |
| `settled` | `#6B675F` | `#A39F96` | "settled up" / zero balance |
| `accent` | `#2F5BEA` | `#6E8BFF` | Links, focus ring, selected chip outline (Kora/Pigment blue submit) |
| `danger` | `#C8322B` | `#FF6B62` | Delete, destructive confirm. Keep it distinct from `owe` |
| `warning-bg` | `#FFF4D6` | `#3A2E0E` | Pending/offline banners |

Rules:
- Green and orange mean money direction **only**. Don't use them for brand, CTAs or illustrations next to balances.
- A balance is always number + word ("you are owed", "you owe"), never color alone (accessibility).
- Category icons get a soft tinted tile from the pastel set `#E8EEDB #F6E3D3 #E1E7F5 #F1E1EC #EFE8D2 #DDEFEA`. In dark mode use the same hue at 18% opacity on `surface`.

### 2.2 Typography

| Role | Family | Notes |
|---|---|---|
| Display / amounts | **Inter Tight 500** on web; **Bricolage Grotesque 600** on mobile (v2), with **Doto 900** for hero amounts | Page titles, the balance hero, amounts on detail screens. Tight negative tracking at large sizes. CSS class `font-display` |
| Accent | **Lora Italic 400** | Only the single emphasised word in a marketing/auth headline ("Who owes what, *sorted.*"). Class `font-accent` |
| Handwriting | **Beth Ellen** | Only handwritten props on the landing page (sticky note, polaroid caption). Never for the logo, headings or numbers: it is not readable at small sizes. Class `font-script` |
| UI / body | **Inter** (web: `next/font`; RN: `@expo-google-fonts/inter`) | Everything else. Use `font-variant-numeric: tabular-nums` for amounts in lists |
| Mono (optional) | **JetBrains Mono** | Only for receipt-OCR raw text and IDs. Stillpage/Arbor use mono labels. Skip it until needed |

Scale (px; RN uses the same numbers):

| Token | Size / line | Weight | Family | Use |
|---|---|---|---|---|
| `display-xl` | 56/60 | 500 | Inter Tight | Marketing hero, auth headline (web) |
| `display` | 40/44 | 500 | Inter Tight | Balance hero amount, auth headline (mobile) |
| `title-1` | 28/34 | 500 | Inter Tight | Screen titles ("Groups", group name) |
| `title-2` | 20/26 | 600 | Inter | Section headers, sheet titles |
| `title-3` | 17/22 | 600 | Inter | Card titles, list primary on mobile |
| `body` | 15/22 | 400 | Inter | Default text |
| `body-strong` | 15/22 | 600 | Inter | List row titles, amounts in rows |
| `caption` | 13/18 | 400 | Inter | Meta lines ("You paid $40.00") |
| `micro` | 11/14 | 600, +0.06em, uppercase | Inter | Section labels ("ACTIVE GROUPS" in the 11-17 2.05.37 style), date dividers |

Instrument Serif was dropped (it read as generic). Display sizes use -0.02 to -0.035em tracking. Inter titles use -0.01em, body 0.

### 2.3 Spacing

A 4px base: `0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`.
- Screen side padding: mobile 20, tablet 24, desktop content 32.
- Card padding: 16 (compact) / 20 (default) / 24 (hero).
- List row: vertical padding 14, height ≥ 64 with an avatar.
- Gap between sections: 32 mobile, 40 desktop.

### 2.4 Radius

| Token | px | Use |
|---|---|---|
| `r-sm` | 8 | Small tags, checkboxes |
| `r-md` | 12 | Inputs, category tiles, thumbnails |
| `r-lg` | 20 | Cards, list groups |
| `r-xl` | 28 | Sheets (top corners), composer card, modals |
| `r-full` | 9999 | Buttons, chips, badges, nav pill, avatars |

Pills everywhere for interactive controls (every reference does this). Cards stay rounded rectangles.

### 2.5 Shadows / elevation

Keep them soft and warm-tinted. Most surfaces get a border instead of a shadow.

| Token | Light | Dark |
|---|---|---|
| `shadow-0` | none + `1px border` | none + `1px border` |
| `shadow-1` (cards on hover, nav pill) | `0 1px 2px rgba(20,20,19,.04), 0 4px 12px rgba(20,20,19,.05)` | `0 0 0 1px #2A2A27` |
| `shadow-2` (composer, popover) | `0 2px 6px rgba(20,20,19,.06), 0 16px 40px rgba(20,20,19,.10)` | `0 16px 40px rgba(0,0,0,.5)` |
| `shadow-3` (modal, sheet) | `0 24px 64px rgba(20,20,19,.18)` | `0 24px 64px rgba(0,0,0,.6)` |

Glass (the floating nav and the sheet header only, as in 10.13.40 and SS 11-16 4.46.14):
`background: color-mix(in srgb, var(--surface) 72%, transparent); backdrop-filter: blur(20px) saturate(1.4)`.
On RN use `expo-blur` `BlurView intensity={40}`.

### 2.6 Motion

Durations are 150ms (hover, press), 220ms (sheet/modal) and 320ms (page). Easing is `cubic-bezier(.2,.8,.2,1)`. Press state: scale .97. Respect reduced-motion.

---

## 3. Components

### Buttons (pill, height 48 mobile / 40 desktop; `sm` = 32)
- **Primary:** `ink` bg, `on-ink` text, weight 600. An optional trailing circle icon (white circle with a black arrow inside the pill) as in Caravan 10.07.48, Patent 10.08.17 and MoundIQ 10.10.21. Use it for flow-forward CTAs like "Save" and "Settle up →".
- **Secondary:** `surface` bg, 1px `border-strong`, `text`.
- **Ghost:** no bg. Text `text`, hover `bg-subtle`.
- **Destructive:** `danger` text on ghost. When confirming, `danger` bg.
- **Icon button:** a 40px circle on `surface` with a border (the back/heart buttons in SS 11-16 4.46.14).
- **FAB (mobile "Add expense"):** a 56px `ink` circle with a "+" or receipt icon, docked in the center of the nav pill (SS 11-17 5.43.53 center button).
- Disabled = 40% opacity. Loading = spinner replaces the label, width stays fixed.

### Inputs
- Height 48, `r-md`, `bg-subtle` fill, no border at rest. Focus: `surface` fill + 2px `accent` ring.
- Label above in `caption` `text-muted`. Errors in `danger` `caption` below.
- **Amount input:** no box. A huge serif number (`display`) with the currency code as a pill button on its left that opens the currency picker. Taken from the Grain "You send 13,550.14 [USD]" card in 10.12.33.
- **Search:** pill shape, a leading magnifier, optional trailing filter icon button (SS 11-17 5.42.55).
- **Segmented control:** a pill track in `bg-subtle` with a white `surface` thumb, as in Kurage "Auto | Fast | Think" (10.10.50) and Wanderlust "Stays | Experience" (11-08 8.38.02). Use it for split modes and tab filters.
- **Chips:** pill, 36 high. Unselected `surface` + border, selected `ink` bg (SS 11-17 5.43.15). Use them for participant selection and category filters.

### Cards
- `surface`, `r-lg`, 1px `border`, `shadow-0`. Hover on web: `shadow-1`.
- **Stat tile:** a micro label plus a `title-1` serif number. Two or three go in a row (SS 11-17 2.05.37 AM "128 in pipeline", glass tiles in 10.13.40).
- **Balance hero card:** see Dashboard.

### List rows (the workhorse)
Structure: `[leading 40px avatar or date block] [title / meta stack] [trailing amount stack]`.
- Title `body-strong`, meta `caption text-muted`, one line, truncated.
- Trailing: a `micro` label ("you lent" / "you borrowed") over a `body-strong` amount in `owed`/`owe`. "not involved" goes in `text-faint`.
- Expense rows lead with a **date block**: month in `micro`, day in `title-3`, stacked. Then a 40px category tile.
- Rows are grouped inside one `r-lg` card with hairline dividers inset 68px (iOS style). The Recline inbox (10.14.53) is the density target on web.
- Mobile swipe actions: left = delete (danger), right = comment.

### Avatars
- Sizes 24 / 32 / 40 / 56 / 88. Circle. Initials fallback on a pastel generated from a hash of the user id, Inter 600.
- **Stack:** overlap -8px with a 2px `surface` ring, max 4, then a "+N" chip (SS 11-16 4.46.53 "+22", 11-17 5.43.53).
- Group avatar: an `r-md` rounded square (not a circle) so groups and people are distinct.

### Balance badges
Pill, 24 high, `caption` 600:
- `owed`: `owed-bg` bg, `owed` text: "you are owed $42.10"
- `owe`: `owe-bg` bg, `owe` text: "you owe $18.00"
- settled: `bg-subtle` bg, `settled` text: "settled up"
The status pills in Grain ("Paid out", "Processing") and Recline ("Interested") are the model.

### Tabs / navigation
- **Mobile bottom nav:** a floating pill 64 high, inset 16 from the edges and 12 from the safe area, glass or `ink` (dark variant from SS 11-16 4.46.34 and SS 11-17 5.42.44). Five slots: Home, Groups, [+ FAB], Activity, Account. Friends lives inside Home/Groups as a segmented toggle. Active item = filled icon + label in a `surface` pill (SS 11-16 4.46.34 green active bubble, but in `surface`/white).
- **In-page tabs:** the segmented control above, or underline tabs (2px `ink` underline, as in Bharat nav 10-23 1.43.35) for 3+ tabs on web.
- **Web top nav (marketing only):** a floating centered pill with logo, links and a black CTA (Roamfield 10.07.32, MoundIQ 10.10.21).

### Modals / sheets
- **Mobile:** a bottom sheet, `r-xl` top corners, a grabber (36x4 `border-strong`), a glass header with the title centered and Cancel/Save on the sides. Full height for Add expense, detents for pickers.
- **Web:** a centered modal, max width 560 (Add expense 640), `r-xl`, `shadow-3`, scrim `rgba(12,12,11,.4)` + 4px blur. Side drawer (480) for expense detail.
- Confirmations: a small modal, 400 wide, destructive button on the right.

### Empty states
- No illustration. A dashed-border box with a `title-1` serif line, a `body text-muted` sentence saying what to do, and one primary pill.
- Copy states the fact: "Nothing to split yet" / "No groups yet" / "You're all settled up".

### Toasts
A pill at the bottom center (above the nav on mobile), `ink` bg, `on-ink` text, optional "Undo" in `accent`-tinted text. Auto-dismiss after 4s.

---

## 4. Screens

### Auth (sign in / sign up / onboarding)
**Inspired by:** SS 12-11 10.10.02 (language picker onboarding), SS 11-17 5.42.55 (Alps "Create new account / Apple / Google"), Caravan 10.07.48, Roamfield 10.07.32.
- Mobile: a full-bleed halftone landscape in the top 55%, a serif headline overlaid ("Who owes what, *sorted.*" with the italic serif word as in 10.10.02), a white primary pill "Continue with email", secondary pills for Apple/Google side by side, and terms in `caption`.
- Email/OTP step: plain paper screen, back icon button, step counter pill top right ("1/3", as in 10.10.02), a big input, sticky black CTA at the bottom.
- Onboarding "set default currency": a chip grid with flags, borrowed directly from 10.10.02.
- Web: split screen. Left 50% is the illustration with the headline, right is the form card, max width 400 (Notebook 11-16 2.15.42 layout).

### Dashboard / Home (balances summary)
**Inspired by:** Aurelia wallet 10.10.36 (balance hero), SS 11-17 2.05.37 AM (stat tiles), SS 11-16 4.46.34 / 11-17 5.43.15 (greeting header).
- Header: avatar + "Hi, Manas" `caption`, notification icon button.
- **Balance hero:** a `micro` label "TOTAL BALANCE" and a `display` serif amount colored by sign ("you are owed $124.50"). Below it two stat tiles side by side: "you owe $32.00" (owe) and "you are owed $156.50" (owed).
- Segmented control: `Friends | Groups`.
- List: people/groups with non-zero balances, sorted by magnitude, each row with a balance badge. A collapsed "Settled up (12)" row at the end.
- Primary actions row: "Settle up" secondary pill, "Add expense" primary pill (web; mobile uses the FAB).

### Groups list
**Inspired by:** SS 11-17 5.43.53 (cards with avatar stacks), SS 11-16 4.46.53 (row cards with "+22").
- Title `title-1` serif "Groups" + a "+" icon button.
- Each group is a row card: an `r-md` group image/emoji tile (56), the name, an avatar stack, and a right-aligned balance badge. Under the name, up to two `caption` lines of per-person balance ("You owe Priya $12").
- Filter chips: All · Outstanding · Settled. An archived section is collapsed.
- Empty: illustration + "Start a group" CTA.

### Group detail (expenses + balances)
**Inspired by:** SS 11-17 5.43.15 (hero image + overlapping sheet), Recline 10.14.53 (dense list), SS 11-12 8.41.14 (chart cards for totals).
- Mobile: a 200px cover (a halftone pattern on a pastel by group type; dark mode uses ember `#3A1C10` for every type) with the back/settings icon buttons, then a `surface` sheet that overlaps it by 24 with the group name in `title-1` serif, an avatar stack and your balance badge.
- Action row of pills: Settle up · Balances · Totals · Export.
- Segmented: `Expenses | Balances`.
  - Expenses: rows grouped by month with `micro` dividers ("DECEMBER 2026"). Settlement rows are visually lighter, with an icon and the text "Priya paid you $40".
  - Balances: a row per member with their net amount, expandable to show "owes X to Y" lines. A simplify-debts toggle sits at the top.
- Web: a two-column layout. The expense list (flex 1) on the left. A right rail (320) with Group balances, a Totals stat tile, and Members.

### Add expense
**Inspired by:** Kora 10.08.07 / Pigment 10.08.12 / Pixie 10.09.10 (composer card with chip controls), Grain 10.12.33 (amount + currency pill), Wanderlust 11-08 8.38.16 (glass form card with stacked fields).
- A full-height sheet (mobile) or a 640 modal (web). Top: "With you and: [chips of selected people/group] [+]".
- **Composer card** (`r-xl`, `shadow-2`): a description field (placeholder "What was it for?") with a category tile button on its left. Under it the **amount** in large serif with a leading currency pill ("INR ▾").
- **Chip bar** below the card (Kora "Products ▾" style): `Paid by you ▾` · `Split equally ▾` · `Today ▾` · `Group ▾` · `📎 Receipt` · `Notes`. Each opens a sub-sheet/popover.
- **Payer sheet:** a list of members with radio buttons, plus "Multiple people" which reveals amount inputs per person with a running "₹X left" footer.
- **Split sheet:** a segmented control `= | 1.23 | % | shares` (equal / exact / percent / shares), the convention of the original Splitwise app, with text labels on web.
  - Equal: a checkbox per member and the per-person amount on the right.
  - Exact/percent/shares: an inline numeric input per member. A sticky footer shows "₹120 of ₹500 left" turning `owed` when it balances and `owe` when it's over.
- **Receipt:** a dashed `r-md` drop zone on web. On mobile the camera/library opens and the thumbnail shows in the chip.
- Save = the primary pill top right on mobile (or sticky bottom), disabled until the split is valid.

### Expense detail with comments
**Inspired by:** SS 11-16 4.46.53 / 11-17 5.43.15 (detail sheet with meta chips), Recline 10.14.53 right pane (comment thread + reply box).
- Header: a category tile (56), the description in `title-1` serif, the amount in `display` serif, and a `caption` "Added by Priya on 11 Dec 2026".
- Meta chips row: date · group · currency · receipt thumbnail (tap to open full screen).
- "Paid by" and "Owed by" sections as compact rows with avatar, name and amount.
- Comments: a chat-like thread with avatar, name, time and text in `bg-subtle` bubbles (own bubbles right-aligned in `ink`/`on-ink`). The composer pill is pinned at the bottom (Kurage "Ask anything…" style input with a round send button).
- Actions: Edit (secondary), Delete (ghost danger) in the header overflow menu.

### Friends
**Inspired by:** SS 11-17 5.44.34 (Perfect Travel Companion cards), SS 11-17 5.43.15 (search + chips).
- A search pill at the top, then "Invite friend" as a primary-outline row.
- Rows: avatar 40, name, `caption` email/phone, balance badge.
- Friend detail: avatar 88, name in `title-1` serif, overall balance, per-group breakdown rows, shared expenses list, "Settle up" + "Remind" pills.

### Settle up
**Inspired by:** Grain 10.12.33 ("You send / Supplier receives" two-card flow, "Confirm & Send"), Aurelia 10.10.36 (send money action).
- Step 1: choose a person (rows with balances, those you owe first).
- Step 2: a card showing payer avatar → arrow → payee avatar, the amount in `display` serif (editable, defaulting to the full debt), a currency pill, a date chip and a group chip.
- An optional payment-method row (cash / UPI / external link). The primary CTA "Record payment →" uses the trailing-circle style.
- Success: a full-screen meadow illustration, "All square with Priya." and Done.

### Activity feed
**Inspired by:** Recline inbox list 10.14.53, SS 11-12 8.42.32 (upcoming schedule list).
- Reverse-chronological rows grouped under `micro` date headers (TODAY, YESTERDAY, 8 DEC).
- Row: an actor avatar with a tiny type badge (expense/payment/comment/group) at the bottom right. Text like "**Priya** added **Dinner** in **Goa trip**". `caption` line: "You owe ₹420" colored by sign · "2h".
- Unread: a 6px `accent` dot on the left and the title in `body-strong`.
- Filter chips: All · Expenses · Payments · Comments.

### Account / settings
**Inspired by:** SS 12-11 10.09.53 (Helvetica sidebar: quiet grouped nav), SS 11-08 8.36.46 (Serenity grouped info cards with icon rows).
- A profile card (avatar 56, name, email, Edit pill).
- Grouped `r-lg` cards of icon rows: Preferences (default currency, language, theme Light/Dark/System as a segmented control), Notifications, Privacy & security, Export data, About/open source (GitHub link), Sign out (danger).
- Each row is a 20px stroke icon in `text-muted`, the label, the current value in `text-muted`, and a chevron.

---

## 5. Platform notes

### Web (Next.js)
- Breakpoints: `sm 640`, `md 768`, `lg 1024`, `xl 1280`. Max content width 1200.
- **≥ lg: three-zone app shell** modeled on Recline (10.14.53) and the 10.09.53 sidebar:
  - Left sidebar, 248 wide, `bg-subtle`: logo, a search pill (⌘K), nav (Dashboard, Activity, All expenses), a GROUPS `micro` section listing groups with balance dots, a FRIENDS section, and the user card at the bottom.
  - Main column: page title in serif, a sticky header with action pills.
  - Right rail, 320 (dashboard/group only): balances, totals, members.
- **md to lg:** the sidebar collapses to a 72px icon rail and the right rail moves below the header as cards.
- **< md:** the mobile layout with the bottom pill nav, same as RN.
- Add expense = a modal. Expense detail = a right drawer (480) so the list keeps its context. Both are URL-addressable (`?expense=123`) for deep links.
- Hover states on all rows (`bg-subtle`). Visible focus rings (`accent`, 2px, offset 2). Keyboard: `N` new expense, `/` search, `Esc` closes.
- Marketing/landing page: plain text nav, `display-xl` serif headline, one CTA, then the product preview (`LedgerPreview`) and a short "How it works". Footer = real links (Download, Privacy, Delete account, GitHub). Keep this out of the app shell.
- Implement tokens as CSS variables on `:root` and `[data-theme=dark]`, with `prefers-color-scheme` as the default. Tailwind `theme.extend` maps to the vars.

### Mobile (React Native / Expo)
- The same token names, exported from one shared `packages/tokens` (TS object). Web turns it into CSS vars, RN uses it directly.
- Floating glass pill bottom nav with a center FAB. Hide it on scroll-down inside long lists and show it on scroll-up.
- Sheets via `@gorhom/bottom-sheet` (likely already a dependency choice; otherwise RN `Modal` with `presentationStyle="pageSheet"` on iOS is enough).
- Large-title headers: the serif `title-1` collapses into a centered `title-3` Inter in a glass header on scroll.
- Touch targets ≥ 44. Haptics: light on chip select, success on save/settle.
- Amount entry uses `keyboardType="decimal-pad"` with the amount field autofocused on open.
- Dark mode follows `useColorScheme()`, with an override in Settings.
- Fonts (mobile v2): load Bricolage Grotesque, Doto and Inter via `expo-font`; no serif accent on mobile. Fall back to the system sans while loading so the UI never blocks.

---

## 6. Top references (if you only open five)

1. `Screenshot 2026-12-11 at 10.07.48 AM.png` (Caravan): the paper + serif + black-pill aesthetic.
2. `Screenshot 2026-12-11 at 10.08.07 AM.png` (Kora): the composer card pattern for Add expense.
3. `Screenshot 2026-12-11 at 10.12.33 AM.png` (Grain): the amount/currency cards, status pills and settle-up flow.
4. `Screenshot 2026-12-11 at 10.14.53 AM.png` (Recline): the desktop app shell and dense list rows.
5. `Screenshot 2026-11-17 at 5.43.15 PM.png` (travel app): mobile chips, overlapping detail sheet and pill bottom nav.
