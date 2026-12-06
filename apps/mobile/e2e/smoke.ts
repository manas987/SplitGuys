// Android smoke (spec §8). Assumes: emulator booted, dev build (`bun run android`, Metro on :8190)
// or release APK installed, API on :3000 with the seeded dev DB. Run: `bun run e2e:android`.
import { mkdirSync, writeFileSync } from "node:fs";
import { adb, back, dumpUi, tap, type, waitFor, waitForAny } from "./adb";

const PKG = "dev.splitguys.app";
const METRO = process.env.METRO_URL ?? "http://10.0.2.2:8190";
const ART = new URL("./artifacts/", import.meta.url).pathname;
mkdirSync(ART, { recursive: true });

let n = 0;
function shot(name: string) {
  const file = `${ART}${String(++n).padStart(2, "0")}-${name}.png`;
  writeFileSync(file, adb("exec-out", "screencap", "-p"));
  return file;
}

async function step(name: string, fn: () => Promise<unknown>) {
  process.stdout.write(`- ${name} ... `);
  try {
    await fn();
    shot(name);
    console.log("ok");
  } catch (e) {
    console.log("FAIL");
    console.error(`  ${(e as Error).message}\n  screenshot: ${shot(`${name}-FAIL`)}`);
    process.exit(1);
  }
}

const description = `Smoke taxi ${Date.now().toString(36)}`;

await step("launch", async () => {
  adb("shell", "am", "force-stop", PKG);
  // Debug (dev-client) build: deep link straight into the Metro bundle (skips the launcher screen).
  // Release build: embedded bundle, no dev scheme; just launch the activity.
  const debuggable = new TextDecoder().decode(adb("shell", "dumpsys", "package", PKG)).includes("DEBUGGABLE");
  if (debuggable) adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d",
    `exp+splitguys://expo-development-client/?url=${encodeURIComponent(METRO)}`, PKG);
  else adb("shell", "am", "start", "-n", `${PKG}/.MainActivity`);
  // A persisted token from an earlier run lands on Home: sign out first.
  if ((await waitForAny(["login-email", "home-balance"], 180_000)) === "home-balance") {
    await tap("tab-account");
    await tap("account-signout");
    await tap("confirm-ok");
    await waitFor("login-email");
  }
});

await step("forgot-password", async () => {
  // Unknown address: same confirmation as a real one (no enumeration), and dodges the 3/hour per-email limit.
  await tap("login-forgot");
  await type("forgot-email", `smoke-${Date.now().toString(36)}@example.com`);
  await tap("forgot-submit");
  await waitFor("forgot-sent");
  await tap("forgot-back-to-login");
  await waitFor("login-email");
});

await step("sign-in", async () => {
  await type("login-email", "alice@example.com");
  await type("login-password", "Password123!");
  await tap("login-submit");
});

await step("home-balances", () => waitFor("home-balance"));

await step("open-group", async () => {
  await tap("tab-groups");
  await tap("group-row-Goa Trip");
  await waitFor("group-add-expense");
});

await step("add-expense", async () => {
  await tap("group-add-expense");
  await type("expense-description", description);
  await type("expense-amount", "12.00");
  await tap("expense-save"); // default split: equal among all members, paid by me
});

await step("expense-in-list", () => waitFor(`expense-row-${description}`));

await step("settle-up", async () => {
  await tap("group-settle");
  await tap("settle-debt-0"); // alice is owed in Goa Trip: first suggested payment to her
  await tap("settle-save");
  await waitFor("group-add-expense"); // modal closed, back on the group
  if (dumpUi().some((x) => x.id === "settle-screen")) throw new Error("settle modal still open");
});

await step("activity-tab", async () => {
  back(); // group → Groups tab
  await tap("tab-activity");
  await waitFor("activity-screen");
  await waitFor("activity-item");
});

await step("sign-out", async () => {
  await tap("tab-account");
  await tap("account-signout");
  await tap("confirm-ok");
  await waitFor("login-email");
});

// Account deletion with a throwaway user (unique email, so reruns never collide).
const doomed = `smoke-del-${Date.now().toString(36)}@example.com`;

await step("signup-throwaway", async () => {
  await tap("login-to-signup");
  await type("signup-name", "Smoke Delete");
  await type("signup-email", doomed);
  await type("signup-password", "Password123!");
  await tap("signup-submit");
  await waitFor("home-balance");
});

await step("delete-wrong-password", async () => {
  await tap("tab-account");
  await tap("account-delete");
  await type("delete-password", "WrongPassword1!");
  await tap("delete-submit");
  await tap("confirm-ok");
  await waitFor("delete-password-error"); // still signed in, on the delete screen
});

await step("delete-account", async () => {
  await type("delete-password", "Password123!"); // a wrong attempt clears the field
  await tap("delete-submit");
  await tap("confirm-ok");
  await waitFor("login-notice");
});

await step("deleted-login-fails", async () => {
  await type("login-email", doomed);
  await type("login-password", "Password123!");
  await tap("login-submit");
  await waitFor("login-password-error");
});

console.log(`android smoke passed; screenshots in ${ART}`);
