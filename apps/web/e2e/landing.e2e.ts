import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const centerX = (b: { x: number; width: number }) => b.x + b.width / 2;

for (const width of [1280, 1660]) {
  test(`landing at ${width}px: nav, hero and preview share the header's center`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const header = centerX((await page.locator("header").first().boundingBox())!);
    for (const sel of ['[data-testid="landing-nav"]', "h1", 'section[aria-label="Product preview"] > div']) {
      expect(Math.abs(centerX((await page.locator(sel).first().boundingBox())!) - header), sel).toBeLessThanOrEqual(2);
    }
  });
}

const clickHow = async (page: import("@playwright/test").Page) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByRole("link", { name: "How it works" }).click();
  // The first frame that has moved: a fixed 60 ms sample could land before the scroll starts or after it ends.
  return page.evaluate(() => new Promise<number>((r) => { const t = () => (scrollY > 0 ? r(scrollY) : requestAnimationFrame(t)); t(); }));
};
/** scrollY once it has stopped changing (and left the top). */
async function settledY(page: import("@playwright/test").Page): Promise<number> {
  let prev = -1;
  for (let i = 0; i < 30; i++) {
    const y = await page.evaluate(() => scrollY);
    if (y === prev && y > 0) return y;
    prev = y;
    await page.waitForTimeout(200);
  }
  throw new Error("scroll never settled");
}

test("'How it works' smooth-scrolls to the section, clear of the sticky header", async ({ page }) => {
  const mid = await clickHow(page);
  const end = await settledY(page);
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(end);
  await expect(page.locator("#how")).toBeInViewport();
  const headerBottom = (await page.locator("header").first().boundingBox())!;
  expect((await page.locator("#how").boundingBox())!.y).toBeGreaterThanOrEqual(headerBottom.y + headerBottom.height);
});

test("'How it works' jumps instantly with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const mid = await clickHow(page);
  expect(mid).toBe(await settledY(page));
  await expect(page.locator("#how")).toBeInViewport();
});
