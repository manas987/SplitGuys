// Android smoke (spec §8). Assumes: emulator booted, dev build (`bun run android`, Metro on :8190)
// or release APK installed, API on :3000 with the seeded dev DB. Run: `bun run e2e:android`.
import { mkdirSync, writeFileSync } from "node:fs";
import { adb, back, dumpUi, tap, type, waitFor, waitForAny } from "./adb";
import { codeFor } from "./outbox";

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
  if ((await waitForAny(["auth-email", "home-balance"], 180_000)) === "home-balance") {
    await tap("tab-account");
    await tap("account-signout");
    await tap("confirm-ok");
    await waitFor("auth-email");
  }
});

/** Email → code (+ name for a new account), reading the code from the dev API's outbox. */
async function signIn(email: string, name?: string) {
  await type("auth-email", email);
  const since = Date.now();
  await tap("auth-submit");
  await waitFor("auth-code");
  await type("auth-code", await codeFor(email, since));
  if (name) await type("auth-name", name);
  await tap("auth-submit");
}

await step("sign-in-after-wrong-code", async () => {
  await type("auth-email", "alice@example.com");
  const since = Date.now();
  await tap("auth-submit");
  const code = await codeFor("alice@example.com", since);
  await type("auth-code", code === "000000" ? "000001" : "000000");
  await tap("auth-submit");
  await waitFor("auth-code-error"); // a wrong code clears the field; the right one still works
  await type("auth-code", code);
  await tap("auth-submit");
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
  await waitFor("auth-email");
});

// Account deletion with a throwaway user (unique email, so reruns never collide).
const doomed = `smoke-del-${Date.now().toString(36)}@example.com`;

await step("signup-throwaway", async () => {
  await signIn(doomed, "Smoke Delete");
  await waitFor("home-balance");
});

await step("new-user-sees-import", async () => {
  await waitFor("home-empty-import"); // Friends tab is empty for a brand-new account
  await tap("home-seg-groups");
  await waitFor("home-empty-groups-import");
  await tap("home-seg-friends");
  await tap("tab-groups");
  await waitFor("groups-empty-import");
  await tap("tab-home");
});

await step("delete-wrong-code", async () => {
  await tap("tab-account");
  await tap("account-delete");
  const since = Date.now();
  await tap("delete-send-code");
  const code = await codeFor(doomed, since);
  await type("delete-code", code === "000000" ? "000001" : "000000");
  await tap("delete-submit");
  await tap("confirm-ok");
  await waitFor("delete-code-error"); // still signed in, on the delete screen
  await type("delete-code", code); // a wrong attempt clears the field; the right code still works
  await tap("delete-submit");
  await tap("confirm-ok");
  await waitFor("login-notice");
});

await step("deleted-email-is-new-again", async () => {
  await type("auth-email", doomed);
  await tap("auth-submit");
  await waitFor("auth-name"); // the address is free: a brand-new account would be created
});

console.log(`android smoke passed; screenshots in ${ART}`);
