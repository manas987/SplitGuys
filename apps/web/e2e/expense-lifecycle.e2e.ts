import { expect, test } from "@playwright/test";
import { addExpenseApi, api, expectBalance, makeGroup, openBalances, uniq } from "./helpers";

test("edit, delete, restore (drawer) and restore (activity feed)", async ({ page }) => {
  const g = await makeGroup(page, 2);
  const all = [g.me.id, ...g.members.map((m) => m.id)];
  const description = uniq("Groceries");
  const e = await addExpenseApi(page, g.id, description, "30000", g.me.id, all);
  const row = page.getByTestId(`expense-row-${description}`);

  // edit amount 300 → 600
  await page.goto(`/groups/${g.id}?expense=${e.id}`);
  await expect(page.getByTestId("expense-drawer")).toBeVisible();
  await page.getByTestId("expense-edit").click();
  await page.getByTestId("expense-amount").fill("600.00");
  await page.getByTestId("expense-save").click();
  await expect(page.getByTestId("add-expense-modal")).toBeHidden();
  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "40000");

  // delete from drawer → flagged in list, out of balances
  await page.goto(`/groups/${g.id}?expense=${e.id}`);
  await page.getByTestId("expense-delete").click();
  await expect(row).toHaveAttribute("data-deleted", "true");
  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "0");

  // restore from drawer
  await page.goto(`/groups/${g.id}?expense=${e.id}`);
  await page.getByTestId("expense-restore").click();
  await expect(row).not.toHaveAttribute("data-deleted", "true");
  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "40000");

  // delete again, restore from the activity feed
  await page.goto(`/groups/${g.id}?expense=${e.id}`);
  await page.getByTestId("expense-delete").click();
  await expect(row).toHaveAttribute("data-deleted", "true");
  await page.goto("/activity");
  const deleted = page.locator('[data-testid="activity-item"][data-type="expense_deleted"]').filter({ hasText: description });
  await deleted.first().getByTestId("activity-restore").click();
  await expect(page.locator('[data-testid="activity-item"][data-type="expense_restored"]').filter({ hasText: description })).toHaveCount(1);
  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "40000");
});

test("comment on a seeded expense", async ({ page }) => {
  const text = uniq("Paid the deposit too");
  await page.goto("/groups");
  await page.getByTestId("group-card").filter({ hasText: "Goa Trip" }).click();
  await page.getByTestId("expense-row-Hotel").click();
  await expect(page.getByTestId("expense-drawer")).toBeVisible();
  await expect(page.getByTestId("comment-item").first()).toBeVisible(); // seeded comment
  await page.getByTestId("comment-input").fill(text);
  await page.getByTestId("comment-submit").click();
  await expect(page.getByTestId("comment-item").filter({ hasText: text })).toBeVisible();
  await expect(page.getByTestId("comment-input")).toHaveValue("");
});

// 1x1 PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("upload a receipt, then view it", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const e = await addExpenseApi(page, g.id, uniq("Taxi"), "50000", g.me.id, [g.me.id, g.members[0]!.id]);

  await page.goto(`/groups/${g.id}?expense=${e.id}`);
  await page.getByTestId("receipt-input").setInputFiles({ name: "r.png", mimeType: "image/png", buffer: PNG });
  const img = page.getByTestId("receipt-image");
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /\/api\/receipts\/[0-9a-f-]{36}/);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1);

  const res = await page.request.get((await img.getAttribute("src"))!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});

test("activity feed shows group, expense and comment events", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const description = uniq("Snacks");
  const e = await addExpenseApi(page, g.id, description, "20000", g.me.id, [g.me.id, g.members[0]!.id]);
  await api(page, "POST", `/expenses/${e.id}/comments`, { content: "yum" });

  await page.goto("/activity");
  const item = (type: string) => page.locator(`[data-testid="activity-item"][data-type="${type}"]`);
  await expect(item("group_created").filter({ hasText: g.name })).toHaveCount(1);
  await expect(item("expense_created").filter({ hasText: description })).toHaveCount(1);
  await expect(item("comment_created").filter({ hasText: description })).toHaveCount(1);
});
