# SplitGuys (open-source Splitwise-style expense splitter)

Web app + REST API (Next.js 16) and an Android app (Expo SDK 58) sharing one TypeScript domain core.

## Prerequisites

- bun 1.3.9, Node 24, Docker (running)
- Android Studio with SDK and an AVD (`Medium_Phone_API_37.0`)

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
```

## Setup

```bash
bun install
cp apps/web/.env.example apps/web/.env
bun run db:up
bun run db:migrate
bun run db:seed
```

## Run

```bash
bun run dev        # web + API on http://localhost:3000, Metro on :8190
bun run android    # first time: builds and installs the dev build on the emulator
```

## Demo logins

All seed users share the password `Password123!`:
`alice@example.com`, `bob@example.com`, `carol@example.com`, `dave@example.com`.

## Test

```bash
bun run test         # file-size check, then unit + real-DB tests in every workspace
bun run e2e          # Playwright (headless chromium)
bun run e2e:android  # adb smoke; needs the emulator, the dev build and the API on :3000
```

## Reset DB

```bash
bun run db:down -- -v && bun run db:up
```

## Layout

`apps/web` (UI + API route handlers), `apps/mobile` (Expo app), `packages/core` (pure domain logic),
`packages/validator` (zod schemas + response types), `packages/api-client` (fetch client + react-query hooks).
The source of truth for everything is [`docs/product/spec.md`](docs/product/spec.md).
