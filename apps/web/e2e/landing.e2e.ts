import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const centerX = (b: { x: number; width: number }) => b.x + b.width / 2;

for (const width of [1280, 1660]) {
  test(`landing at ${width}px: nav pill, hero and preview share the header's center`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const header = centerX((await page.locator("header").first().boundingBox())!);
    for (const sel of ['[data-testid="landing-nav"]', "h1", 'section[aria-label="Product preview"] > div']) {
      expect(Math.abs(centerX((await page.locator(sel).first().boundingBox())!) - header), sel).toBeLessThanOrEqual(2);
    }
  });
}
