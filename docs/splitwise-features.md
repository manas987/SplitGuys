# Splitwise Feature Inventory (for an open-source clone)

Sources: splitwise.com, splitwise.com/pro, the Splitwise help center, the dev.splitwise.com API v3.0 docs, and App Store listings. Nothing here required logging in.
Tags: **[MVP]** = in open-source v1. **[LATER]** = after v1.
MVP scope: auth, groups, friends, expenses with all split types, balances, settle up, simplify debts, multi-currency, receipts, comments, activity.
**(Pro)** marks features that Splitwise charges for.

---

## 1. Auth and accounts
- [MVP] Sign up with email, password and name. Log in and log out.
- [MVP] Password reset by email.
- [LATER] Email verification. The API has `registration_status` ("confirmed", "invited", "dummy").
- [LATER] Google, Apple and Facebook sign-in (OAuth).
- [MVP] Profile: first name, last name, email, avatar picture (small, medium and large; `custom_picture`).
- [MVP] Default currency for the user (`default_currency`), used for new expenses.
- [LATER] Locale and language (`locale`), time zone, and date and number formatting.
- [LATER] Change email or password. The API's `update_user` takes `email` and `password`.
- [LATER] Notification preferences: per-event email toggles and push toggles.
- [LATER] Delete account. Export your data (JSON backup is a Pro feature).
- [LATER] Two-factor authentication.
- [LATER] Public OAuth and API-key access for third-party apps.
- [MVP] "Invited" placeholder users: someone you add by email before they sign up. Their balance carries over when they register.

## 2. Friends
- [MVP] Add a friend by email, with an optional first and last name. A placeholder user is created if they have no account (`create_friend`).
- [LATER] Add several friends at once (`create_friends`), or add from phone contacts (mobile).
- [MVP] Friends list, each showing the net balance with that friend per currency (`balance[]`).
- [MVP] Friend detail page: the balance broken down by group (`groups[].balance[]`), plus every shared expense, including group ones and non-group ones (group_id 0).
- [MVP] Non-group expenses between friends (stored with a `friendship_id`).
- [MVP] Remove a friend (`delete_friend`). Splitwise blocks this while a balance is outstanding.
- [LATER] Hide friends who are settled up ("show settled-up friends" toggle).
- [LATER] Friend suggestions. Block a user.

## 3. Groups
- [MVP] Create a group with a name and members. Members can be added by user id or by name and email (`users__N__*`). The creator is added automatically.
- [MVP] Group types: `home`, `trip`, `couple`, `other`. The API also lists `apartment` and `house`. The type only affects the icon and defaults.
- [MVP] Add or remove members. Removal fails if the member's balance is not zero.
- [MVP] Leave a group. Allowed only when settled.
- [MVP] Group balances: each member's balance per currency (`members[].balance[]`), plus a debts list (`original_debts`, or `simplified_debts` when simplifying).
- [MVP] "Simplify group debts" setting (`simplify_by_default`). See section 8.
- [MVP] Delete a group (this deletes its expenses) and undelete it (`delete_group`, `undelete_group`).
- [LATER] Group avatar and cover photo (`avatar`, `cover_photo`).
- [MVP] Invite link for a group (`invite_link`). Anyone with the link can join.
- [LATER] Group default split (Pro), for example 60/40. See section 5.
- [LATER] Whiteboard or notes for the group (older web feature).
- [LATER] Group-level currency conversion (Pro). See section 9.
- [LATER] Archive or hide groups that are settled.
- [LATER] Group totals: total spent, your share, and charts.

## 4. Expenses: core
- [MVP] Add an expense with a description, cost (a decimal string with 2 places), currency, date, and group (or none, which is group_id 0).
- [MVP] The participants can be a group's members, a subset of them, or friends outside any group.
- [MVP] Notes or details: a free-text `details` field.
- [MVP] Category: a two-level hierarchy (parent > subcategory, for example Utilities > Electricity). An expense must use a subcategory, and "General/Other" is the default.
- [LATER] Auto-suggest the category from the description.
- [MVP] Receipt image upload, with large and original sizes (`receipt`). Free tier: standard resolution.
- [LATER] High-resolution receipt storage (Pro, 10GB).
- [MVP] Edit an expense. Any change to the shares replaces all of them.
- [MVP] Delete and restore an expense: soft delete with `deleted_at` and `deleted_by`, undone by `undelete_expense`. Deleted expenses stay visible and restorable in the activity feed.
- [MVP] Audit fields: `created_by`, `updated_by`, `deleted_by`, and created, updated and deleted timestamps.
- [MVP] An expense detail page shows who paid, who owes what, the comments, and the history of changes.
- [LATER] Quick-add from a home-screen widget, shortcuts, or Siri (mobile).
- [LATER] Import card transactions (Pro, US only).
- [LATER] Free-tier daily expense cap. Splitwise limits free users to about 3–4 per day. Don't copy this.

## 5. Split types
Every split type ends up as one `paid_share` and one `owed_share` per user. Within an expense, Σpaid = Σowed = cost.
- [MVP] **Split equally** among the selected people. Leftover cents go to some participants, by a deterministic rule.
- [MVP] **Exact amounts**: each person's owed amount, which must sum to the cost.
- [MVP] **Percentages**: these must sum to 100%. Amounts are rounded to cents with the remainder spread out.
- [MVP] **Shares**: weights, such as 2 shares for one person and 1 for another (for example, nights stayed).
- [MVP] **Adjustment**: a +/- amount per person, with the rest split equally.
- [MVP] **Multiple payers**: "paid by multiple people", with each payer's paid amount summing to the cost.
- [MVP] **One person paid, the other owes the full amount** ("you are owed the full amount", "they owe the full amount"). This is a 2-person shortcut.
- [MVP] A payer does not have to be a participant. For example, A pays and only B and C owe.
- [MVP] Validation: amounts can't be negative, the totals must match, and at least one payer and one participant are required.
- [LATER] **Default split** per group (Pro): new expenses start from a saved percentage or share setup.
- [LATER] Remember the last split used per group (a convenience).

## 6. Itemized split
- [LATER] Enter line items, each with an amount and the people who share it. Tax and tip are added proportionally.
- [LATER] Receipt OCR scanning that fills in the items automatically (Pro).
- [LATER] Store the items. The API exposes `expense_bundle_id` for grouped and itemized expenses.

## 7. Recurring expenses
- [LATER] `repeat_interval`: `never`, `weekly`, `fortnightly`, `monthly`, `yearly`. Uses the fields `repeats` and `next_repeat`.
- [LATER] Automatically create the next instance on schedule (a cron job or worker).
- [LATER] Email reminders before the next repeat (`email_reminder`, `email_reminder_in_advance`).
- Note: the MVP can store `repeat_interval` as "never" now, so the schema is ready later.

## 8. Settle up, payments and simplify debts
- [MVP] **Record a payment** ("Settle up"): payer, recipient, amount, currency, date, and an optional group. It is stored as an expense with `payment=true`. The payer's paid_share is the amount and the recipient's owed_share is the amount.
- [MVP] Settle up suggests the amount owed in each currency, which you can edit for a partial payment.
- [MVP] Settle up from a friend's page (across all groups) or within a group.
- [MVP] Payments appear in balances, the activity feed, and the expense list, styled differently.
- [MVP] Edit and delete payments, the same way as expenses.
- [LATER] Payment integrations: Venmo, PayPal, Splitwise Pay (US), and UPI or deep links. `transaction_confirmed` tracks confirmed external payments.
- [LATER] "Remind" a friend to pay by email or push.
- [MVP] **Simplify debts** per group: reduce the number of payments while keeping every net balance the same. Nobody ends up owing more in total.
  - Algorithm: compute each member's net balance per currency. Then greedily match the largest debtor with the largest creditor and transfer min(|debt|, credit). Repeat until all balances are zero. The result is at most n-1 transfers. Truly minimal is NP-hard, so greedy is fine.
  - The output fills `simplified_debts[]` ({from, to, amount, currency_code}). `original_debts[]` holds the raw pairwise debts.
  - It can be toggled per group. A notification is sent when it changes (type 11).
  - It runs separately for each currency (no conversion).
- [LATER] Simplify across groups for a friend pair ("all groups" view).

## 9. Balances
- [MVP] **Per expense**: `net_balance = paid_share - owed_share` for each user.
- [MVP] **Per friend**: the net amount across all shared expenses and groups, per currency, with a per-group breakdown.
- [MVP] **Per group**: each member's net balance per currency, plus the pairwise or simplified debts.
- [MVP] **Overall dashboard**: total balance, "you owe", and "you are owed", broken down by friend, per currency.
- [MVP] Balances are kept separately per currency. Nothing is implicitly converted.
- [MVP] Balances are calculated from the expense shares. Optionally cache them, but store the shares as the source of truth.

## 10. Multi-currency
- [MVP] Choose any currency per expense. There are ~150 currencies (`get_currencies`: `currency_code`, `unit` symbol), mostly ISO 4217 plus a few others (such as BTC).
- [MVP] A user default currency, and optionally a group default.
- [MVP] Balances and settle-up are per currency. You can owe USD and EUR to the same person.
- [MVP] Display money with the currency symbol and the right number of decimals.
- [LATER] **Currency conversion** (Pro): convert all of a group's or friend's balances into one currency at the current rate. This creates conversion entries and sends notifications (types 14 and 15).
- [LATER] Show approximate totals in the default currency using live FX rates.

## 11. Comments
- [MVP] Comment on any expense or payment (`create_comment`: expense_id, content).
- [MVP] List comments (`get_comments`) and delete your own comment (soft delete with `deleted_at`).
- [MVP] System comments: automatic entries for edits, like "X updated the cost from 10 to 12" (`comment_type`: "System" or "User").
- [MVP] `comments_count` on an expense.
- [LATER] @mentions and reactions.

## 12. Activity feed
- [MVP] A chronological feed of events involving you: expense added, updated, deleted or restored; payment recorded; comment added; added to or removed from a group; group created, updated, deleted or restored; friend added.
- [MVP] Each entry links to its source (an expense, group or friend) and shows the effect on you ("you owe $5", "you get back $10").
- [MVP] Restore a deleted expense from the feed.
- [LATER] Filter the feed by group or friend, and infinite scroll beyond a page.

## 13. Notifications
- [MVP] In-app notifications built from activity, with a read marker (`notifications_read`, `notifications_count`).
- Notification type codes from the API: 0 expense added, 1 expense updated, 2 expense deleted, 3 comment added, 4 added to group, 5 removed from group, 6 group deleted, 7 group settings changed, 8 added as friend, 9 removed as friend, 10 news, 11 debt simplification, 12 group undeleted, 13 expense undeleted, 14 group currency conversion, 15 friend currency conversion.
- [LATER] Email notifications, each with a per-type toggle.
- [LATER] Push notifications (mobile).
- [LATER] Weekly or monthly summary emails, and "you're owed" reminders.

## 14. Search, export and reports
- [LATER] Expense search by description, notes or amount (Pro on Splitwise). Free in the clone.
- [LATER] Filter expenses by date range or updated range. The API has `dated_after`, `dated_before`, `updated_after`, `updated_before`, and limit/offset paging. Paging itself is [MVP].
- [LATER] **Export CSV** per group or friend: date, description, category, cost, currency, and one column per member's net. Free on Splitwise.
- [LATER] Charts and graphs (Pro): spending by category and month, and your share versus the total.
- [LATER] Totals: total group spending, and your total paid and owed for a period.
- [LATER] Full JSON backup and export (Pro).

## 15. Invitations
- [MVP] Adding an unknown email to a group or as a friend creates an invited placeholder user, who can later claim the account.
- [LATER] Send an invitation email to that address (needs an email provider). MVP: show a copyable link instead.
- [MVP] Group invite link: join a group through a token URL. Regenerating the link revokes the old one.
- [LATER] Invite by SMS or contacts (mobile). Referral links.

## 16. Pro-only features (Splitwise) and how the clone handles them
| Splitwise Pro feature | Clone |
|---|---|
| Unlimited expenses per day | Always unlimited |
| Currency conversion | [LATER], free |
| Charts and graphs | [LATER] |
| Receipt scanning (OCR) and itemization | [LATER] |
| Expense search | [LATER], free |
| Default split settings per group | [LATER] |
| Transaction import (link a card, US) | [LATER], probably never |
| 10GB high-resolution receipt storage, JSON backup | [LATER] |
| Ad-free, early access | Not applicable |

## 17. Platform and misc
- [MVP] Responsive web app. A mobile-friendly layout covers the "apps" for v1.
- [LATER] Native iOS and Android apps, offline add with later sync, widgets.
- [LATER] Dark mode, i18n.
- [LATER] Public REST API that mirrors dev.splitwise.com (OAuth2, API keys, rate limiting with 429).
- [MVP] Money is stored as integer minor units or decimals, never floats. The API sends money as decimal strings.

---

## Data model summary (from the dev.splitwise.com API v3.0)

The API uses `/api/v3.0/` with OAuth2 or an API key. Writes use flattened form keys such as `users__0__paid_share`. Many writes return HTTP 200 with `errors` that are not empty, so check `errors` and `success`.

**User**
- `id` int, `first_name`, `last_name`, `email`, `registration_status` (confirmed, invited, dummy)
- `picture` {small, medium, large}, `custom_picture` bool
- Current user only: `default_currency`, `locale`, `notifications_read` datetime, `notifications_count` int, `notifications` {added_as_friend: bool, …}

**Friend** = User +
- `balance[]`: {currency_code, amount (decimal string; positive = they owe you)}
- `groups[]`: {group_id, balance[]: {currency_code, amount}}
- `updated_at`

**Group**
- `id`, `name`, `group_type` (home, trip, couple, other, apartment, house), `updated_at`
- `simplify_by_default` bool, `invite_link`
- `members[]`: User + `balance[]` {currency_code, amount}
- `original_debts[]` and `simplified_debts[]`: {from: user_id, to: user_id, amount: "12.34", currency_code}
- `avatar` {original, xxlarge, xlarge, large, medium, small}, `custom_avatar`, `cover_photo` {xxlarge, xlarge}
- Group id 0 is the pseudo-group for non-group expenses.

**Expense** (payments are expenses too)
- `id`, `group_id` (0 = none), `friendship_id`, `expense_bundle_id`
- `description`, `details` (notes), `payment` bool, `transaction_confirmed` bool
- `cost` decimal string ("25.00"), `currency_code`
- `date` (user-chosen datetime), `created_at`, `updated_at`, `deleted_at` (null unless deleted)
- `created_by`, `updated_by`, `deleted_by`: User summaries
- `repeats` bool, `repeat_interval` (never, weekly, fortnightly, monthly, yearly), `next_repeat`, `email_reminder` bool, `email_reminder_in_advance`
- `category` {id, name} (via `category_id`)
- `receipt` {large, original} URLs
- `comments_count`
- `users[]` (the split, which is the source of truth):
  - `user_id`, `user` {id, first_name, last_name, picture}
  - `paid_share` decimal string, `owed_share` decimal string, `net_balance` = paid - owed (decimal string)
  - Invariant: Σpaid_share = Σowed_share = cost
- `repayments[]`: {from, to, amount}, the pairwise debts this expense creates

Create or update an expense in one of two ways:
- `split_equally=true` (needs `group_id`; the current user paid)
- explicit `users__N__user_id` (or `__email`, `__first_name`, `__last_name`) with `users__N__paid_share` and `users__N__owed_share`

The client converts every split type (exact, percent, shares, adjustment) into these shares. The server stores only the shares, so for the clone consider also storing `split_type` and the raw inputs, so edits can show the original UI. On update, sending any `users__*` field replaces all shares.

**Comment**
- `id`, `content`, `comment_type` (System, User), `relation_type` ("ExpenseComment"), `relation_id` (expense id)
- `created_at`, `deleted_at`, `user` {id, first_name, last_name, picture}

**Notification**
- `id`, `type` int (codes in section 13), `created_at`, `created_by` user id
- `content`: limited HTML (strong, strike, small, br, font color)
- `image_url`, `image_shape` (square, circle)
- `source` {type ("Expense", "Group", …), id, url}

**Currency**
- `currency_code` ("USD", "BTC", …), `unit` (symbol, for example "$" or "R$")

**Category**
- `id`, `name`, `icon`, `icon_types` {slim {small, large}, square {large, xlarge}}
- `subcategories[]`, in a two-level tree. Expenses reference a subcategory id.

**Endpoints (reference)**
- Users: `get_current_user`, `get_user/{id}`, `update_user/{id}`
- Groups: `get_groups`, `get_group/{id}`, `create_group`, `delete_group/{id}`, `undelete_group/{id}`, `add_user_to_group`, `remove_user_from_group`
- Friends: `get_friends`, `get_friend/{id}`, `create_friend`, `create_friends`, `delete_friend/{id}`
- Expenses: `get_expense/{id}`, `get_expenses` (group_id, friend_id, dated_after, dated_before, updated_after, updated_before, limit=20, offset), `create_expense`, `update_expense/{id}`, `delete_expense/{id}`, `undelete_expense/{id}`
- Comments: `get_comments?expense_id`, `create_comment`, `delete_comment/{id}`
- Notifications: `get_notifications` (updated_after, limit)
- Other: `get_currencies`, `get_categories`

**Clone schema suggestion (minimal)**
- `users`
- `friendships` (user_a, user_b)
- `groups`
- `group_members`
- `expenses`
  - Plus `split_type` and `payment` flags.
  - Use `group_id` or `friendship_id` (nullable), not the magic id 0.
- `expense_shares` (expense_id, user_id, paid_share, owed_share, as NUMERIC(14,2) or bigint cents)
- `comments`
- `activities` (actor, verb, subject_type, subject_id, payload JSON)
  - Per-user notification read state comes from the activity feed.
- `currencies` and `categories` (seed data)
- `group_invites` (token)

Balances and debts are derived with SQL aggregates over `expense_shares` that are not deleted, grouped by currency.
