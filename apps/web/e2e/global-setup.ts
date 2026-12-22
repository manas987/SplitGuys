import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { request } from "@playwright/test";
import { BASE_URL, OUTBOX_DIR, SEED_USERS, authFile, codeFor } from "./helpers";

const webDir = fileURLToPath(new URL("..", import.meta.url));

/** Runs after webServer is up: migrate + reset/seed the E2E DB, then save one logged-in storageState per seed user. */
export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error("E2E_DATABASE_URL missing (apps/web/.env)");
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: "", BLOB_READ_WRITE_TOKEN: "", NODE_ENV: "test" as const, RECEIPTS_DIR: "./.data/receipts-e2e" };
  rmSync(join(webDir, OUTBOX_DIR), { recursive: true, force: true });

  for (const script of ["src/server/db/migrate.ts", "src/server/db/seed.ts"]) {
    execFileSync("bun", [script], { cwd: webDir, env, stdio: "inherit" });
  }

  for (const user of SEED_USERS) {
    const ctx = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
    const email = `${user}@example.com`;
    const started = await ctx.post("/api/auth/start", { data: { email } });
    if (!started.ok()) throw new Error(`start ${user} -> ${started.status()} ${await started.text()}`);
    const res = await ctx.post("/api/auth/verify", { data: { email, code: await codeFor(email) } });
    if (!res.ok()) throw new Error(`verify ${user} -> ${res.status()} ${await res.text()}`);
    await ctx.storageState({ path: authFile(user) });
    await ctx.dispose();
  }
}
