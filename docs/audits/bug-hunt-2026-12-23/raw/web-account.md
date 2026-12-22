# web-account: Web /account page (AccountView, DeleteAccountDialog, their hooks and API calls)

### [high] "Delete account" submitted offline is queued and runs later, even after the user cancels
- Where: apps/web/src/views/DeleteAccountDialog.tsx:45, :75 ; packages/api-client/src/react/mutations.ts:47, :124 (`useDeleteAccount`; offline.ts:23-31 sets `networkMode` for queries only, so mutations default to "online")
- Trigger: get the code while online, lose connection, type it, press "Delete account" (spinner, no message), press Cancel or X, reconnect before the code expires, without reloading the page.
- Impact: TanStack pauses the mutation and resumes all paused mutations on reconnect, even with the dialog unmounted. The account is irreversibly deleted after the user backed out. The per-call `leaveTo` is skipped (unmounted), so there is also no "account deleted" landing.
- Confidence: high
- Fix idea: `networkMode: "always"` for non-queued mutations, so offline fails at once with "Couldn't reach the server".

### [medium] Offline: Sign out, Save name, currency and "Email me a code" hang silently and fire later
- Where: apps/web/src/views/AccountView.tsx:56, :79, :91, :126 ; DeleteAccountDialog.tsx:51 ; packages/api-client/src/react/offline.ts:23-31 (defaults only cover queries)
- Trigger: go offline, press "Sign out". The mutation is paused, `onError` never runs, the button stays disabled with no toast. Navigate away, keep working offline, reconnect.
- Impact: the promised "Couldn't sign out" toast never appears. On reconnect the logout is sent and `qc.clear()` runs unprompted, with no redirect (the view is gone). Any expenses queued after the sign-out attempt are resumed alongside it and can be wiped or rejected 401. Save name spins forever, the currency select snaps back to the old value with no feedback, and the delete-code button spins.
- Confidence: high for the hang and deferred execution; medium for loss of later queued writes
- Fix idea: same as above (`networkMode: "always"` for non-queued mutations).

### [medium] Failed "Send a new code" removes the code input, stranding the valid code
- Where: apps/web/src/views/DeleteAccountDialog.tsx:49 (`!send.isSuccess`), :61
- Trigger: code sent, press "Send a new code", the resend fails (429 rate limit or network).
- Impact: `useMutation` drops success state on each new `mutate`, so the input vanishes (also briefly during every resend) and the earlier, still valid code cannot be entered. Only "Email me a confirmation code" is left, which hits the same limit. `AuthForm` keeps a separate `sent` state for exactly this reason.
- Confidence: high
- Fix idea: keep a `sent` state set in `onSuccess`, as AuthForm does.

### [medium] After account deletion the deleted user's cached data can stay in localStorage
- Where: apps/web/src/views/DeleteAccountDialog.tsx:45 ; packages/api-client/src/react/mutations.ts:47 ; offline.ts:237 (`throttleTime: 1000`)
- Trigger: delete the account; the last persist ran under 1 s before the response (the mutation going pending triggers one), and `/?deleted=1` answers before the throttle window ends.
- Impact: `qc.clear()` only schedules the persisted write; `location.replace` can unload the page first. The `splitguys-cache` key keeps name, email, balances and expenses on the device, and the next page restores it. Mobile deletes the key explicitly (apps/mobile/src/state/AuthProvider.tsx:34); web never does, on delete or sign-out (closing the tab within 1 s of sign-out has the same result).
- Confidence: medium (timing race traced, not reproduced)
- Fix idea: `localStorage.removeItem(CACHE_KEY)` on logout and delete success.

### [low] Sign out can end on /login?next=%2Faccount via a full reload
- Where: apps/web/src/views/AccountView.tsx:56 ; mutations.ts:45 ; apps/web/src/lib/api.ts:7-13
- Trigger: sign out; `qc.clear()` runs, AccountView re-renders on the mutation success, `useMe` builds a fresh query and calls /api/me, which returns 401 before `router.replace("/login")` has committed.
- Impact: `toLogin` sees pathname `/account` and hard-replaces to `/login?next=%2Faccount`; the next person to sign in lands on Account. `leaveTo` guards this race for delete but not for sign-out.
- Confidence: medium
- Fix idea: `onSuccess: () => leaveTo("/login")`.

### [low] Name editor: no Enter/Escape, and a stale or raw error message stays
- Where: apps/web/src/views/AccountView.tsx:71, :78-79, :83
- Trigger: (a) type a name and press Enter: nothing happens (input is not in a form). (b) Save fails (network, or a name with a bidi/control character), then press Cancel: the error stays under the card. The text is the raw "Network request failed" or "Invalid request". The same box also shows currency-change errors.
- Impact: keyboard users cannot submit, and the error is unclear and sticks after cancel.
- Confidence: high
- Fix idea: wrap in a `<form onSubmit>`, call `update.reset()` on Cancel, map errors to friendly copy.

### [low] Theme control has no accessible name
- Where: apps/web/src/views/AccountView.tsx:97-98 ; apps/web/src/components/ui/segmented.tsx:15
- Trigger: screen reader on Account.
- Impact: announced as an unnamed radio group with "Light/Dark/System"; the visible "Theme" text is not associated (arrow-key radio navigation is also absent).
- Confidence: high
- Fix idea: give `Segmented` an `aria-label` prop and pass "Theme".

### [low] Manual theme override does not update the browser chrome colour
- Where: apps/web/src/views/AccountView.tsx:28-36 ; apps/web/src/app/(app)/layout.tsx:7-12
- Trigger: OS light, choose Dark (or the reverse) on a phone or installed PWA.
- Impact: `theme-color` is keyed only on `prefers-color-scheme`, so the status/address bar stays in the opposite colour to the page.
- Confidence: high
- Fix idea: also set the `meta[name=theme-color]` content when the override changes.
