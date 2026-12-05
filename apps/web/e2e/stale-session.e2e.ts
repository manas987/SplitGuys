import { expect, test } from "@playwright/test";
import { BASE_URL, PASSWORD } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

// Regression: a stale sw_session (e.g. after a DB reseed) used to loop /dashboard ⇄ /login forever.
test("stale session cookie lands on /login once, no redirect loop, then login works", async ({ page, context }) => {
  await context.addCookies([{ name: "sw_session", value: "stale-token", url: BASE_URL, httpOnly: true, sameSite: "Lax" }]);
  let navigations = 0;
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) navigations++;
  });

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/, { timeout: 5_000 });
  const settled = page.url();
  await page.waitForTimeout(3_000);
  expect(page.url()).toBe(settled);
  expect(navigations).toBeLessThan(5);
  expect((await context.cookies()).some((c) => c.name === "sw_session")).toBe(false);

  await page.getByTestId("login-email").fill("alice@example.com");
  await page.getByTestId("login-password").fill(PASSWORD);
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("balance-hero")).toBeVisible();
});
