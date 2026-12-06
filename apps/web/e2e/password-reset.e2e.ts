import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, PASSWORD, resetLinkFor, uniq } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

const NEW_PASSWORD = "Brand-new-pass-42";

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
}

async function setNewPassword(page: Page) {
  await page.getByTestId("reset-password").fill(NEW_PASSWORD);
  await page.getByTestId("reset-confirm").fill(NEW_PASSWORD);
  await page.getByTestId("reset-submit").click();
}

test("forgot → emailed link → reset → old password fails, new works → link is single-use", async ({ page, playwright }) => {
  const email = `${uniq("reset").replace(/\s/g, "-")}@e2e.test`;
  const api = await playwright.request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { Origin: BASE_URL } });
  expect((await api.post("/api/auth/signup", { data: { name: "Reset Tester", email, password: PASSWORD, client: "web" } })).ok()).toBe(true);
  await api.dispose();

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByTestId("forgot-email").fill(email);
  await page.getByTestId("forgot-submit").click();
  await expect(page.getByTestId("forgot-sent")).toContainText("If an account exists for that email, we've sent a reset link. It expires in 1 hour.");

  const link = await resetLinkFor(email);
  await page.goto(link);
  await expect(page).toHaveURL(`${BASE_URL}/reset-password`); // token stripped from the address bar
  await setNewPassword(page);
  await expect(page.getByTestId("reset-done")).toBeVisible();
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login/);

  await login(page, email, PASSWORD);
  await expect(page.getByTestId("login-error")).toBeVisible();
  await login(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.context().clearCookies();
  await page.goto(link);
  await setNewPassword(page);
  await expect(page.getByText("This link is invalid or has expired")).toBeVisible();
  await page.getByRole("link", { name: /request a new/i }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("unknown email gets the same confirmation", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByTestId("forgot-email").fill("nobody-here@e2e.test");
  await page.getByTestId("forgot-submit").click();
  await expect(page.getByTestId("forgot-sent")).toBeVisible();
});

test("missing token → invalid link state; stale session cookie doesn't redirect away", async ({ page, context }) => {
  await context.addCookies([{ name: "sw_session", value: "stale-token", url: BASE_URL, httpOnly: true, sameSite: "Lax" }]);
  await page.goto("/reset-password");
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.getByText("This link is invalid or has expired")).toBeVisible();
  await page.goto("/forgot-password");
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByTestId("forgot-email")).toBeVisible();
});
