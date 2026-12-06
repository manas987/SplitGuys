import { expect, test } from "@playwright/test";
import { BASE_URL, PASSWORD, api, uniq } from "./helpers";

async function openDelete(page: import("@playwright/test").Page, password: string) {
  await page.goto("/account");
  await page.getByTestId("account-delete").click();
  await page.getByTestId("delete-password").fill(password);
  await page.getByTestId("delete-submit").click();
}

test.describe("fresh user", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("wrong password keeps you signed in; right password deletes and lands on a calm notice", async ({ page }) => {
    const email = `${uniq("del").replace(/\s/g, "-")}@e2e.test`;
    await page.goto("/signup");
    await page.getByTestId("signup-name").fill("Delete Me");
    await page.getByTestId("signup-email").fill(email);
    await page.getByTestId("signup-password").fill(PASSWORD);
    await page.getByTestId("signup-submit").click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await openDelete(page, "not-my-password");
    await expect(page.getByTestId("delete-error")).toHaveText("That password isn't right.");
    await expect(page).toHaveURL(/\/account$/);
    expect((await api<{ email: string }>(page, "GET", "/me")).email).toBe(email); // still signed in

    await page.getByTestId("delete-password").fill(PASSWORD);
    await page.getByTestId("delete-submit").click();
    await expect(page).toHaveURL(`${BASE_URL}/?deleted=1`);
    await expect(page.getByTestId("deleted-notice")).toContainText("Your account was deleted");
    expect((await page.context().cookies()).some((c) => c.name === "sw_session")).toBe(false);

    await page.goto("/login");
    await page.getByTestId("login-email").fill(email);
    await page.getByTestId("login-password").fill(PASSWORD);
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toBeVisible();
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
  await openDelete(page, PASSWORD);
  await expect(page.getByTestId("delete-error")).toContainText("Settle up with everyone before deleting your account.");
  await page.getByTestId("delete-settle-link").click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
