import { expect, test } from "@playwright/test";
import { BASE_URL, api, codeFor, signInUi, uniq } from "./helpers";

/** Account → Delete → email me a code → enter it (`wrong` sends a different 6 digits). */
async function openDelete(page: import("@playwright/test").Page, email: string, wrong = false) {
  await page.goto("/account");
  await page.getByTestId("account-delete").click();
  const since = Date.now();
  await page.getByTestId("delete-send-code").click();
  const code = await codeFor(email, since);
  await page.getByTestId("delete-code").fill(wrong ? (code === "000000" ? "000001" : "000000") : code);
  await page.getByTestId("delete-submit").click();
  return code;
}

test.describe("fresh user", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("wrong code keeps you signed in; right code deletes and lands on the deleted notice", async ({ page }) => {
    const email = `${uniq("del").replace(/\s/g, "-")}@e2e.test`;
    await page.goto("/login");
    await signInUi(page, email, "Delete Me");
    await expect(page).toHaveURL(/\/dashboard$/);

    const code = await openDelete(page, email, true);
    await expect(page.getByTestId("delete-error")).toHaveText("That code is wrong or has expired. Send a new one.");
    await expect(page).toHaveURL(/\/account$/);
    expect((await api<{ email: string }>(page, "GET", "/me")).email).toBe(email); // still signed in

    await page.getByTestId("delete-code").fill(code);
    await page.getByTestId("delete-submit").click();
    await expect(page).toHaveURL(`${BASE_URL}/?deleted=1`);
    await expect(page.getByTestId("deleted-notice")).toContainText("Your account was deleted");
    expect((await page.context().cookies()).some((c) => c.name === "sw_session")).toBe(false);

    await page.goto("/login"); // the address is free again: signing in asks for a name (a brand-new account)
    await page.getByTestId("auth-email").fill(email);
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("auth-name")).toBeVisible();
  });

  test("/delete-account explains deletion publicly", async ({ page }) => {
    await page.goto("/delete-account");
    await expect(page).toHaveURL(/\/delete-account$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Delete your SplitGuys account");
    await page.getByRole("link", { name: "Sign in to delete" }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
  });
});

test("seeded user with balances is told to settle up first", async ({ page }) => {
  const b = await api<{ totals: { netMinor: string }[] }>(page, "GET", "/balances");
  expect(b.totals.some((t) => t.netMinor !== "0")).toBe(true); // guard: alice must have open balances
  await openDelete(page, "alice@example.com");
  await expect(page.getByTestId("delete-error")).toContainText("Settle up with everyone before deleting your account.");
  await page.getByTestId("delete-settle-link").click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
