import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, OUTBOX_DIR, authFile } from "./e2e/helpers";

const envFile = new URL(".env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.e2e\.ts/,
  globalSetup: "./e2e/global-setup.ts",
  workers: 1,
  retries: 0,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    headless: true,
    storageState: authFile("alice"),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "bun run build && bunx next start --port 3100",
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    env: {
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
      APP_ORIGIN: BASE_URL,
      RECEIPTS_DIR: "./.data/receipts-e2e",
      MAIL_OUTBOX_DIR: OUTBOX_DIR,
      RESEND_API_KEY: "", // never send real mail from e2e, even if apps/web/.env has a key
    },
  },
});
