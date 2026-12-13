import { expect, test } from "@playwright/test";
import { signInUi, uniq } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("a brand-new user is pointed at the Splitwise importer from the dashboard and the empty Groups page", async ({ page }) => {
  await page.goto("/login");
  await signInUi(page, `${uniq("fresh").replace(/\s/g, "-")}@e2e.test`, "Fresh User");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("import-card")).toBeVisible();

  await page.goto("/groups");
  await page.getByTestId("groups-empty-import").click();
  await expect(page).toHaveURL(/\/import$/);
  await expect(page.getByTestId("import-drop")).toBeVisible();
});
