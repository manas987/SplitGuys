import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("manifest is served with the install fields and its icons resolve", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({ name: "SplitGuys", short_name: "SplitGuys", start_url: "/dashboard", display: "standalone", theme_color: "#F7F5F0", background_color: "#F7F5F0" });
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/png");
  }
});

test("pages link the manifest and iPhone home-screen metadata", async ({ page, request }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle(/SplitGuys$/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(touch!)).status()).toBe(200);
  await expect(page.locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]').first()).toHaveAttribute("content", "yes");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "SplitGuys");
});

test("/privacy renders publicly", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await expect(page.getByText("Resend", { exact: false }).first()).toBeVisible();
});
