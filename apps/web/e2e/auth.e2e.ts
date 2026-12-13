import { expect, test } from "@playwright/test";
import { codeFor, signInUi, uniq } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("new email: code + name creates the account; sign out; protected redirect; sign back in with a code", async ({ page }) => {
  const email = `${uniq("new").replace(/\s/g, "-")}@e2e.test`;

  await page.goto("/login");
  await expect(page.getByText("No passwords")).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-name")).toBeVisible(); // new: asks for a name
  await page.getByTestId("auth-code").fill(await codeFor(email));
  await page.getByTestId("auth-name").fill("Erik Tester");
  await page.getByTestId("auth-submit").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("balance-hero")).toBeVisible();

  await page.goto("/account");
  await page.getByTestId("account-signout").click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  await page.getByTestId("auth-email").fill(email);
  const since = Date.now();
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-code")).toBeVisible();
  await expect(page.getByTestId("auth-name")).toHaveCount(0); // existing: code only
  await page.getByTestId("auth-code").fill(await codeFor(email, since));
  await page.getByTestId("auth-submit").click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("wrong code shows an error and stays on login", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("auth-email").fill("bob@example.com");
  const since = Date.now();
  await page.getByTestId("auth-submit").click();
  const code = await codeFor("bob@example.com", since);
  await page.getByTestId("auth-code").fill(code === "000000" ? "000001" : "000000");
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("auth-error")).toHaveText("That code is wrong or has expired.");
  await expect(page).toHaveURL(/\/login/);
});

test("/signup redirects to /login", async ({ page }) => {
  await page.goto("/signup");
  await expect(page).toHaveURL(/\/login$/);
});

test("signInUi helper works for seed users", async ({ page }) => {
  await page.goto("/login");
  await signInUi(page, "carol@example.com");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("an invite link (/login?email=…) arrives with the email filled in", async ({ page }) => {
  await page.goto("/login?email=invited%2Bx%40example.com");
  await expect(page.getByTestId("auth-email")).toHaveValue("invited+x@example.com");
});
