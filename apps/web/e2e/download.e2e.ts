import { expect, test } from "@playwright/test";
import { E2E_APK } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } }); // public page: signed out

test("/download shows the build and the link serves the APK", async ({ page }) => {
  await page.goto("/download");
  await expect(page.getByTestId("download-version")).toHaveText(E2E_APK.version);
  await expect(page.getByTestId("download-sha256")).toHaveText(/^[0-9a-f]{64}$/);
  const href = await page.getByTestId("download-android").getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/vnd.android.package-archive");
  expect(res.headers()["content-disposition"]).toContain(E2E_APK.fileName);
  expect((await res.body()).toString()).toBe(E2E_APK.body);
});

test("login page links to /download", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Get the Android app" }).click();
  await expect(page).toHaveURL(/\/download$/);
});
