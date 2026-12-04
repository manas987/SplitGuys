import { expect, test } from "@playwright/test";
import { PASSWORD, uniq } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("signup, logout, protected redirect, login with next", async ({ page }) => {
  const email = `${uniq("signup").replace(/\s/g, "-")}@e2e.test`;

  await page.goto("/signup");
  await page.getByTestId("signup-name").fill("Erik Tester");
  await page.getByTestId("signup-email").fill(email);
  await page.getByTestId("signup-password").fill(PASSWORD);
  await page.getByTestId("signup-submit").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("balance-hero")).toBeVisible();

  await page.goto("/account");
  await page.getByTestId("account-signout").click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);

  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(PASSWORD);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("balance-hero")).toBeVisible();
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("login-email").fill("alice@example.com");
  await page.getByTestId("login-password").fill("not-the-password");
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-error")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
