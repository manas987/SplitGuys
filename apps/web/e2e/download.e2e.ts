import { expect, test, type Page } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } }); // public pages: signed out

async function expectCentered(page: Page, testId: string) {
  const box = (await page.getByTestId(testId).boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(Math.abs(box.x + box.width / 2 - vw / 2)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw); // no sideways scroll
}

for (const width of [390, 1660]) {
  test(`/download at ${width}px: Play/iOS copy, no APK, centered`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/download");
    await expect(page.getByRole("heading", { name: "SplitGuys on your phone" })).toBeVisible();
    // The e2e build has no NEXT_PUBLIC_PLAY_STORE_URL, so the Android row reads "coming soon".
    await expect(page.getByText("Android — coming soon to Google Play")).toBeVisible();
    await expect(page.getByText(/Coming to the App Store later/)).toBeVisible();
    await expect(page.locator('a[href*=".apk"], a[href*="/api/download"], a[download]')).toHaveCount(0);
    await expect(page.getByText(/apk|sha-256/i)).toHaveCount(0);
    await expectCentered(page, "download-card");
  });
}

test("the APK endpoint is gone", async ({ request }) => {
  expect((await request.get("/api/download/android")).status()).toBe(404);
});

test("login links to the app page and privacy", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Get the app" }).click();
  await expect(page).toHaveURL(/\/download$/);
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
});
