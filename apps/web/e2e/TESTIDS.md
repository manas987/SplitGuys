# Test IDs required by E2E (web `data-testid`, mobile `testID`)

`<userId>` = user uuid, `<CUR>` = currency code, `<description>` = expense description verbatim.
Names already in WEB's code are kept (`split-mode-*`, `split-value-*`, `split-include-*`, `expense-row-*`).

## Web

| testid | where | notes |
|---|---|---|
| `auth-email` `auth-submit` `auth-code` `auth-name` `auth-error` `auth-resend` `auth-back` | /login | email → code (+ name when `newUser`); honours `?next=`; `/signup` redirects here |
| `login-error` | /login | shown on 401 |
| `download-card` `download-play` / `download-play-soon` | /download | Play link only when NEXT_PUBLIC_PLAY_STORE_URL is set |
| `account-signout` | /account | logout → `/login` |
| `balance-hero` | /dashboard | always rendered (also when settled) |
| `dashboard-balance-<CUR>` | /dashboard hero | one per currency; attr `data-minor` = signed `netMinor` |
| `new-group-button` `group-name-input` `group-create-submit` | /groups + New group dialog | create → `/groups/<id>` |
| `group-card` | /groups | one per group, contains group name; click opens it |
| `group-title` | /groups/[id] | text = group name |
| `group-tab-balances` | /groups/[id] | Balances tab |
| `group-balance-<userId>-<CUR>` | Balances tab | attr `data-minor` = member's signed net (`memberBalances`); text shows formatted amount; zero rows may be omitted |
| `debt-row` | Balances tab | one per suggested debt (simplified or original per toggle); attrs `data-from`, `data-to` (userIds), `data-minor`, `data-currency` |
| `debt-settle` | inside `debt-row` | opens SettleUpModal prefilled |
| `settle-modal` `settle-amount` `settle-save` | SettleUpModal | `settle-amount` is an input prefilled e.g. `500.00` |
| `settle-rest` `settle-amount-error` | SettleUpModal | "₹X still owed after this" on a partial amount; error when more than owed (save disabled) |
| `group-deleted-banner` `group-restore-banner` | /groups/[id] | shown only for a deleted group |
| `comment-delete` | Comments | own comments; opens `confirm-dialog` |
| `member-email-input` `member-name-input` `member-add-submit` | /groups/[id]/settings | add member by email |
| `member-row` | settings | one per member, contains email |
| `group-simplify-toggle` | settings | checkbox or `role="switch"` with `aria-checked`; PATCHes on change (no separate save) |
| `add-expense-modal` | `?add=1` overlay | |
| `expense-description` `expense-amount` `expense-save` | AddExpenseModal | save disabled on SplitError; also used for edit |
| `expense-currency` | AddExpenseModal | Radix select: click it, then `[role=option][data-value=CODE]` |
| `split-mode-<equal\|exact\|percent\|shares\|adjustment>` | SplitEditor | |
| `split-value-<userId>` | SplitEditor | exact/adjustment money ("50.00"), percent ("50"), shares ("2") |
| `split-include-<userId>` | SplitEditor | equal-mode participant toggle |
| `split-remaining` | SplitEditor | visible while exact/percent has some left or over |
| `payer-select` | PayerPicker | Radix select: click it, then `[role=option][data-value=USERID]`; default = me |
| `expense-row-<description>` | any expense list | attr `data-deleted="true"` when soft-deleted; click opens drawer |
| `expense-drawer` | `?expense=<id>` | |
| `expense-edit` `expense-delete` `expense-restore` | drawer | delete is immediate (no confirm); restore shown when deleted |
| `comment-item` `comment-input` `comment-submit` | drawer | input clears after post |
| `receipt-input` | drawer | `<input type="file">` |
| `receipt-image` | drawer | `<img src="/api/receipts/<id>">` |
| `activity-item` | /activity | attr `data-type` = activity type; text includes expense description / group name |
| `activity-restore` | inside `expense_deleted` item | |
| `sidebar-toggle` | Sidebar header (≥lg) | `aria-expanded`, `aria-label` "Collapse sidebar"/"Expand sidebar"; Cmd/Ctrl+B; state in `sg_sidebar` cookie |
| `sidebar-add-expense` | Sidebar | accessible name "Add expense" (icon-only when collapsed) |
| `sidebar-lists` | Sidebar | GROUPS/FRIENDS sub-lists; hidden when collapsed / at md |
| `not-found` | `not-found.tsx` | rendered for missing / not-visible group URLs |

## Mobile (resource-id via `testID`)

Spec §7: `auth-email` `auth-submit` `auth-code` `auth-name` `home-balance` `tab-groups` `group-row-<name>` `fab-add`
`expense-description` `expense-amount` `expense-save` `expense-row-<description>`.
Plus: `tab-account`, `account-signout` (exist), and **`group-add-expense`** (add button on group detail →
`expenses/new?groupId=`; the tab FAB isn't visible on the stacked group screen). New-expense default: equal split
over all group members, paid by me, so description + amount + save is enough.
