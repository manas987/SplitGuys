# Mobile app (structure)

> Expo / React Native app (Android first) in `apps/mobile`: expo-router routes, feature screens, a small UI kit, and the shared API client. Last verified against code: 2026-12-19.

## Files
| Path | Role |
|---|---|
| `apps/mobile/src/app/` | expo-router routes (thin files rendering a feature screen) — [screens.md](screens.md) |
| `apps/mobile/src/app/_layout.tsx` | root: providers, fonts, splash, auth guard (`Stack.Protected`), `<LiveSync/>`, `ToastHost` |
| `apps/mobile/src/app/+native-intent.tsx` | every incoming link passes here; join links are remembered (`rememberJoin`) |
| `apps/mobile/src/features/<area>/` | screens and pure helpers — [features.md](features.md) |
| `apps/mobile/src/ui/` | UI kit, theme, haptics, toasts — [ui-kit.md](ui-kit.md) |
| `apps/mobile/src/state/` | `AuthProvider`, `authReducer`, `tokenStore` (SecureStore), `queryClient` (AsyncStorage, NetInfo, AppState), `api.ts`, `pendingJoin.ts` |
| `apps/mobile/src/env.ts` | `resolveApiUrl`, `releaseApiUrl`, `isLocalHost`, `env.EXPO_PUBLIC_API_URL` |
| `apps/mobile/app.config.ts` | Expo config: App Links hosts, network security config, release signing plugins |
| `apps/mobile/e2e/` | Android smoke test over adb (`smoke.ts`, `adb.ts`, `outbox.ts`) |

## How it works
### Providers (`src/app/_layout.tsx`)
`GestureHandlerRootView` → `PersistQueryClientProvider(queryClient, persist)` (`onSuccess` → `onRestored`) → `AuthProvider` → `Api` (`makeApi(() => signOut())` + `registerQueue`) → `RootStack`. Fonts: Inter Tight 500, Lora italic, Inter 400/600; splash hides once auth status and fonts are ready.

### Auth
- `AuthProvider` loads the token from SecureStore (`sw.token`) → `{status: "loading" | "signedIn" | "signedOut", token, notice?}` (`state/authReducer.ts`).
- `signIn(token)` stores it; `signOut(notice?)` clears the token and the whole query cache; the notice shows once on the login screen.
- Sign-in UI: `features/auth/AuthForm.tsx` (email → code, name when new) with `client: "mobile"`, so the token comes back in the body.
- `api.ts`: `createApi({baseUrl: EXPO_PUBLIC_API_URL, getToken: tokenStore.get, onUnauthorized})`; `receiptHeaders()` gives the Bearer header for images.

### Navigation guard
`Stack.Protected guard={status === "signedIn"}` wraps every app screen (`SIGNED_IN` list + modals `expenses/new`, `settle`); `guard={status === "signedOut"}` wraps `(auth)`. Changing auth status re-routes automatically, no `router` call needed. A join link opened while signed out is replayed with `router.push("/join/<code>")` after sign-in (`takeJoin`).

### Theme and haptics
- `ui/theme.ts`: `useColors()` picks light/dark from `useColorScheme()`; `fonts`, `type` scale, `space`, `radius`, `pastels`. Values copied from [../product/design-system.md](../product/design-system.md) (`ponytail:` two copies with web `globals.css`).
- Account → Appearance: `state/theme.ts` saves the choice in AsyncStorage and applies it with `Appearance.setColorScheme`; `_layout.tsx` calls `loadScheme()` at startup.
- `ui/haptics.ts`: `haptic.select` (chips, tabs), `tap` (FAB, swipe reveal), `success` (saved), `warn` (removed). Fire-and-forget.

### API URL
`env.ts`: default `http://10.0.2.2:3000` on Android emulator, `http://localhost:3000` otherwise. Plain http only for 10.0.2.2, localhost and private LAN IPs. Release builds must set an https non-local `EXPO_PUBLIC_API_URL` (`releaseApiUrl`, called from `app.config.ts`) unless `SPLITWISE_LOCAL_BUILD=1`.

## Running
- Dev on the emulator: start the API (`bun run dev` at the root, or `bun run --cwd apps/web dev`), boot an emulator, then in `apps/mobile` run `bunx expo run:android` (or `bun run android` from the root, Metro on port 8190). JS edits hot-reload through Metro; only native changes (app.config.ts, new native deps) need a rebuild.
- Metro only: `bun run --cwd apps/mobile dev` (`expo start --port 8190`) with an installed dev build.
- Release APK/AAB: see [../ops/release-android.md](../ops/release-android.md). In short: `export EXPO_PUBLIC_API_URL=https://<api-host>`, `bunx expo prebuild --platform android --clean --no-install`, then `(cd android && ./gradlew assembleRelease)` (APK) or `bundleRelease` (Play). Signing comes from `~/.gradle/gradle.properties`.
- Smoke test: `bun run e2e:android` (emulator + API with seeded dev DB).

## Rules and invariants
- The session token lives only in SecureStore, never AsyncStorage (`state/tokenStore.ts`).
- Hermes lacks `crypto.randomUUID`; `state/queryClient.ts` polyfills it with `expo-crypto` (queued creates need it).
- NetInfo drives React Query's online state; AppState drives refetch-on-focus.
- Money: never `Number()`; use core `parseMoney`/`formatMoney` (`ui/amountFormat.ts`).

## Tests
`bun test src e2e` in `apps/mobile`: `state/*.test.ts`, `features/**/*.test.ts`, `ui/*.test.ts`, `e2e/adb.test.ts`. Android smoke: `e2e/smoke.ts`.

## Gotchas
- Lint: `bun run lint` at the repo root (oxlint).
- `signOut` clears the cache (the confirm warns about unsynced writes); `signOut(undefined, true)` on a 401 keeps it so queued writes sync after signing back in.
- During UI work, avoid rebuilding the APK after every change; rely on hot reload.

## Known issues
U-19, F-06, F-07, F-13.
