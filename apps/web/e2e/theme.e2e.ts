import { expect, test, type Page } from "@playwright/test";

// Dark mode exists only inside the signed-in app; public pages are always paper-light.
test.use({ colorScheme: "dark" });
test.beforeEach(async ({ page }) => page.addInitScript(() => localStorage.setItem("theme", "dark")));

const PAPER = "rgb(247, 245, 240)";
const INK_BG = "rgb(12, 12, 11)";
const look = (page: Page) => page.evaluate(() => {
  const html = getComputedStyle(document.documentElement);
  return { html: html.backgroundColor, body: getComputedStyle(document.body).backgroundColor, scheme: html.colorScheme };
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const path of ["/", "/login", "/signup", "/forgot-password", "/reset-password", "/download", "/privacy", "/delete-account"]) {
    test(`${path} stays light under a dark preference`, async ({ page }) => {
      await page.goto(path);
      expect(await look(page)).toEqual({ html: PAPER, body: PAPER, scheme: "light" });
    });
  }
});

test("app honours dark; leaving it returns to light", async ({ page }) => {
  await page.goto("/");
  expect((await look(page)).html).toBe(PAPER);
  await page.getByRole("link", { name: "Sign in" }).click(); // signed in → proxy sends us to /dashboard
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect.poll(() => look(page)).toEqual({ html: INK_BG, body: INK_BG, scheme: "dark" });
  await page.goBack();
  await expect.poll(async () => (await look(page)).html).toBe(PAPER);
});
