import { expect, test } from "@playwright/test";

// ≥lg sidebar collapses to the 72px icon rail; state lives in the sg_sidebar cookie.
test.use({ viewport: { width: 1280, height: 800 } });

const TABS = [
  ["Dashboard", "/dashboard"], ["Groups", "/groups"], ["Friends", "/friends"],
  ["Activity", "/activity"], ["Spending", "/spending"], ["All expenses", "/expenses"],
] as const;

test("toggle collapses to an icon rail, persists, and Cmd/Ctrl+B expands it", async ({ page }) => {
  await page.goto("/dashboard");
  const toggle = page.getByTestId("sidebar-toggle");
  const nav = page.getByRole("navigation", { name: "Main" });
  const shell = page.locator("[data-app]");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAttribute("aria-label", "Collapse sidebar");
  await expect(nav.getByText("All expenses")).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-label", "Expand sidebar");
  for (const [label, href] of TABS) {
    await expect(nav.getByText(label, { exact: true })).toBeHidden();
    await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByTestId("sidebar-lists")).toBeHidden();
  await expect(page.getByTestId("sidebar-add-expense")).toHaveAccessibleName("Add expense");
  await expect(nav.getByRole("link", { name: "Dashboard", exact: true })).toHaveClass(/bg-surface/);
  await expect.poll(() => shell.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe("72px");

  await page.reload();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByText("Dashboard", { exact: true })).toBeHidden();

  // Typing in a field must not toggle.
  await page.evaluate(() => { const i = document.createElement("input"); i.id = "probe"; document.body.append(i); });
  await page.locator("#probe").focus();
  await page.keyboard.press("ControlOrMeta+b");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.locator("#probe").blur();

  await page.keyboard.press("ControlOrMeta+b");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAttribute("aria-label", "Collapse sidebar");
  await expect(nav.getByText("All expenses")).toBeVisible();
  await expect.poll(() => shell.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe("248px");
});
