# web-landing: Web landing page `/` (apps/web/src/app/page.tsx and everything it renders)

### [high] Invisible ledger layer sits over the "Start a group" button and swallows clicks
- Where: apps/web/src/components/landing/ReceiptPile.tsx:78-81 (vs hero wrapper :64); CTA in apps/web/src/views/LandingView.tsx:47
- Trigger: Load `/` without scrolling on a short viewport, e.g. 375x667 phone, or a laptop with 1280x720 / 1366x650 inner size (no reduced motion). The ledger wrapper is `absolute inset-0 z-20`, above the `z-10` hero, with `opacity: 0` and `translateY(40vh)` at p=0. It has no `pointer-events-none`, so its top edge is about 64 + 0.4vh + 0.03(vh-64) px: ~349px at vh=667 (CTA at ~328-376), ~372px at vh=720 (CTA at ~382-430 if the h1 wraps to two lines). Only the inner card div is `inert`; the wrapper and `section` are still hit-testable. The `?deleted=1` notice pushes the CTA further down into it.
- Impact: The page's only hero call to action is partly or fully unclickable; taps land on an invisible element. Not covered by e2e (landing.spec.ts never clicks it; it uses 900px height).
- Confidence: high for the stacking/hit-testing (traced); medium for the exact pixel thresholds (computed, not rendered)
- Fix idea: add `pointer-events-none` to the ledger wrapper (its content is inert anyway).

### [medium] Ledger card is clipped with no way to see the rest on short viewports
- Where: apps/web/src/components/landing/ReceiptPile.tsx:62,78; apps/web/src/components/landing/LedgerPreview.tsx:44-86
- Trigger: Viewport height under about 620px (landscape phone 844x390, small or zoomed laptop window) without reduced motion. The stage is `sticky h-[calc(100dvh-4rem)] overflow-hidden`; the card (header, balance, 3 rows, 3 payments, roughly 550px) is centred in it with `items-center`.
- Impact: Top (group name, balance) and bottom (suggested payments) are cut off equally, and scrolling cannot reveal them because the stage is pinned.
- Confidence: medium (heights estimated from classes)
- Fix idea: apply the pinned/pile layout only above a min height (like the reduced-motion fallback), or scale the card to fit.

### [medium] Landing claims "open source" but the repo has no license
- Where: apps/web/src/views/LandingView.tsx:45 ("Free and open source."); also apps/web/src/app/layout.tsx:19 and apps/web/src/app/manifest.ts:8
- Trigger: A visitor follows the GitHub link. `git ls-files` has no LICENSE/COPYING file and neither package.json has a `license` field.
- Impact: Without a license the code is all rights reserved; nobody may legally use, modify or self-host it, so the claim is false.
- Confidence: high
- Fix idea: add a LICENSE file (owner picks which).

### [low] "Simplify a group's debts to the fewest payments" is not true
- Where: apps/web/src/views/LandingView.tsx:12; packages/core/src/debts.ts:21-42 (greedy, as documented in docs/architecture/money-and-splits.md)
- Trigger: nets A=+6, B=+4, C=-4, D=-3, E=-3. Greedy gives 4 payments (C->A 4, D->B 3, E->A 2, E->B 1); 3 suffice (C->B 4, D->A 3, E->A 3).
- Impact: Marketing promises an optimum the app does not compute.
- Confidence: high
- Fix idea: reword to "to fewer payments".

### [low] "How it works" overshoots: the header offset is applied twice
- Where: apps/web/src/components/landing/SmoothScroll.tsx:17 (`anchors: { offset: -72 }`) plus apps/web/src/views/LandingView.tsx:54 (`scroll-mt-20`)
- Trigger: Click "How it works". Lenis 1.3.30 already subtracts the target's `scroll-margin-top` (80px) in `scrollTo` (lenis.mjs ~line 886-889), then adds the -72 offset.
- Impact: The section lands 152px below the viewport top instead of about 72-80px, leaving a band of the previous section under the 64px header (heading at ~248px). The e2e only asserts "at least below the header", so it passes.
- Confidence: high
- Fix idea: drop the `offset` and keep `scroll-mt-20`.

### [low] Faded-out hero button stays keyboard focusable while invisible
- Where: apps/web/src/components/landing/ReceiptPile.tsx:64-67
- Trigger: Scroll past 30% of the stage (hero opacity 0), then Tab / Shift+Tab: focus goes to "Start a group", which is invisible and behind the ledger layer.
- Impact: Keyboard users lose the focus indicator; Enter navigates to /login from an unseen control.
- Confidence: high
- Fix idea: set `visibility: hidden` (or `inert`) once --h reaches 1.

### [low] "Start a group" does not lead to starting a group, and signed-in visitors are offered "Sign in"
- Where: apps/web/src/views/LandingView.tsx:35,47; apps/web/src/proxy.ts:19
- Trigger: Click "Start a group": it links to plain `/login` (no `next`), so after sign-in (or immediately, if signed in) the user lands on `/dashboard` with no new-group dialog. A signed-in visitor on `/` also still sees "Sign in".
- Impact: CTA label does not match what happens.
- Confidence: high
- Fix idea: link to `/login?next=%2Fgroups%3Fnew%3D1` (and make proxy honour `next` for signed-in users).

## Checked, no issue
Preview arithmetic (bill 2,800; total 20,800; you are owed 6,800; payments match), bigint use in the count-up, dates in the sample trip, reduced-motion layout, scroll progress math and listener cleanup, light-only public theme versus the theme script, footer/GitHub links against the git remote, `?deleted=1` notice.
