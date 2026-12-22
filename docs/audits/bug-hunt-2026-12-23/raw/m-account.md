# m-account: Mobile Account tab (apps/mobile/src/app/(tabs)/account.tsx)

Read: account.tsx, AccountScreen, account/delete.tsx, DeleteAccountScreen, deleteAccount.ts, import route + ImportScreen + ImportPeopleList (import entry), PickerSheets, the ui kit used, state/*, layouts, api-client client/errors/endpoints/queries/mutations/offline/pending/sync, Me and EmailAuth server code and routes, validator auth/common, backlog. `/expenses` and `/spending` are separate routes, only their entry rows were checked. Nothing was run; findings are traced from code (working tree).

### [high] Account deletion confirmed while offline is held, then runs on reconnect
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:27-33; packages/api-client/src/react/mutations.ts:47; offline.ts:23-31 (`queryDefaults` sets `networkMode` for queries only, so mutations keep React Query's "online" default)
- Trigger: request the code, lose the connection, enter it, confirm Delete. The mutation pauses (spinner, no message). Press Back, assuming it did not happen. Connection returns, or the app is refocused online, within the code's 10-minute life, without the app having been killed.
- Impact: the account is permanently deleted in the background (query-core resumes paused mutations on online/focus). The per-call onSuccess (`signOut(DELETED_NOTICE)`) does not fire for an unmounted screen; only `qc.clear()` runs, so the user later lands on login via a 401 with no explanation.
- Confidence: high
- Fix idea: `networkMode: "always"` for deleteAccount so it fails at once with the existing "Can't reach the server" error.

### [medium] Offline: name, currency, send-code and import actions hang with no message, then run later or are lost
- Where: apps/mobile/src/features/account/AccountScreen.tsx:34,66; DeleteAccountScreen.tsx:52; features/import/ImportScreen.tsx (`preview.mutate`, `run.mutate`); mutations.ts:43,46 (none of these are in QUEUED)
- Trigger: offline, save a name, pick a currency, tap "Email me a confirmation code", or choose/import a file.
- Impact: spinners with no offline message; the currency sheet closes and the row keeps the old value; the name Save button and currency changes share one `update`. Paused writes are not persisted or counted by `usePendingWrites`, so an app kill or Sign out drops a name/currency change without warning. An import left pending runs later even if the user has left the screen.
- Confidence: high
- Fix idea: set `networkMode: "always"` on these non-queued definitions only (not as a global default, which would break the offline write queue).

### [medium] Delete-account screen says "Send a new one" but has no way to send one
- Where: apps/mobile/src/features/account/DeleteAccountScreen.tsx:50-57; message at deleteAccount.ts:10
- Trigger: code sent, then it expires, never arrives, or is rejected as wrong (dies after 5 guesses).
- Impact: the send button has been replaced by the input; the user must leave the screen and return.
- Confidence: high
- Fix idea: keep a "Send a new code" button under the input.

### [medium] Five currencies have no name and cannot be found by name
- Where: apps/mobile/src/features/expenses/PickerSheets.tsx (`NAMES` vs core currencies.ts:5-12)
- Trigger: open Default currency and search "lira", "dinar", "riyal" or "shekel"; or look at TRY, KWD, BHD, SAR, ILS.
- Impact: empty results for supported currencies; those five rows have no subtitle. Affects every screen using CurrencySheet.
- Confidence: high
- Fix idea: add TRY, KWD, BHD, SAR, ILS to `NAMES` (or move names into core's currency table).

### [low] Account name input has no length limit and the server error is "Invalid request"
- Where: apps/mobile/src/features/account/AccountScreen.tsx:48,64; server http/route.ts:95; validator common.ts `Name` (max 100, no control/bidi characters)
- Trigger: save a name longer than 100 characters.
- Impact: unexplained "Invalid request" below the Appearance control, far from the field (likely off screen with the keyboard up), and it stays while the user edits. Backlog A-10 lists "input max lengths" as done for mobile.
- Confidence: high
- Fix idea: `maxLength={100}` and pass the error to the Input's `error` prop.

### [low] Account tab has no loading or error state for the profile
- Where: apps/mobile/src/features/account/AccountScreen.tsx:41-68
- Trigger: `me` not cached and the fetch is slow, fails, or the device is offline.
- Impact: only the title, Sign out and version show; no spinner, message or retry. The device-only Appearance control is hidden too.
- Confidence: high
- Fix idea: render a loading/error state and move Appearance outside the `u` gate.

### [low] Clearing the name leaves an empty field with no explanation
- Where: apps/mobile/src/features/account/AccountScreen.tsx:32-35,48-50
- Trigger: delete the whole name and press Done.
- Impact: nothing happens; no Save button, no error, and the field stays blank while the tab is mounted.
- Confidence: high
- Fix idea: reset `name` to null on blur when the trimmed value is empty.

### [low] Currency search text survives closing the sheet; no-match list is blank
- Where: apps/mobile/src/features/expenses/PickerSheets.tsx (`CurrencySheet`, `q` cleared only in the row onPress)
- Trigger: type a search, close with back or the backdrop, reopen. Or search for something with no match.
- Impact: list reopens still filtered (current currency may be hidden); no "no matches" text.
- Confidence: high
- Fix idea: clear `q` on close and add an empty row.
