import { expect, test } from "@playwright/test";
import { BASE_URL, addExpenseApi, authFile, expectBalance, findGroup, makeGroup, memberId, openBalances, uniq } from "./helpers";

test("seeded Goa Trip shows INR and USD balances separately (spec §8 pinned nets)", async ({ page }) => {
  const goa = await findGroup(page, "Goa Trip");
  const id = (u: string) => memberId(goa, `${u}@example.com`);

  await openBalances(page, goa.id);
  await expectBalance(page, id("alice"), "INR", "360000");
  await expectBalance(page, id("bob"), "INR", "-20000");
  await expectBalance(page, id("carol"), "INR", "-220000");
  await expectBalance(page, id("erin"), "INR", "-120000");
  await expectBalance(page, id("alice"), "USD", "4500");
  await expectBalance(page, id("bob"), "USD", "-2250");
  await expectBalance(page, id("carol"), "USD", "-2250");
  await expectBalance(page, id("erin"), "USD", "0");
  await expect(page.getByTestId(`group-balance-${id("alice")}-INR`)).toContainText("3,600.00");
  await expect(page.getByTestId(`group-balance-${id("alice")}-USD`)).toContainText("$45.00");
});

test("dashboard hero shows one line per currency (dave: USD only)", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: authFile("dave") });
  const page = await ctx.newPage();
  await page.goto(`${BASE_URL}/dashboard`);
  await expect(page.getByTestId("dashboard-balance-USD")).toHaveAttribute("data-minor", "30000");
  await expect(page.getByTestId("dashboard-balance-INR")).toHaveCount(0);
  await ctx.close();
});

test("expense in a second currency adds a separate balance line", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const m1 = g.members[0]!.id;
  await addExpenseApi(page, g.id, uniq("Thali"), "10000", g.me.id, [g.me.id, m1], "INR");
  const usd = uniq("Souvenir");

  await page.goto(`/groups/${g.id}?add=1&groupId=${g.id}`);
  await page.getByTestId("expense-description").fill(usd);
  await page.getByTestId("expense-currency").click();
  await page.locator('[role=option][data-value="USD"]').click();
  await page.getByTestId("expense-amount").fill("20.00");
  await page.getByTestId("expense-save").click();
  await expect(page.getByTestId(`expense-row-${usd}`)).toBeVisible();

  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "5000");
  await expectBalance(page, g.me.id, "USD", "1000");
  await expectBalance(page, m1, "INR", "-5000");
  await expectBalance(page, m1, "USD", "-1000");
});

test("simplify debts toggle changes the suggested payments", async ({ page }) => {
  // A paid for M1, M1 paid for M2 → original: M1→A, M2→M1 (2); simplified: M2→A (1)
  const g = await makeGroup(page, 2, { simplify: false });
  const [m1, m2] = [g.members[0]!.id, g.members[1]!.id];
  await addExpenseApi(page, g.id, uniq("A for M1"), "1000", g.me.id, [m1]);
  await addExpenseApi(page, g.id, uniq("M1 for M2"), "1000", m1, [m2]);

  const debts = page.getByTestId("debt-row");
  await openBalances(page, g.id);
  await expect(debts).toHaveCount(2);

  await page.goto(`/groups/${g.id}/settings`);
  const toggle = page.getByTestId("group-simplify-toggle");
  await expect(toggle).not.toBeChecked();
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/api/groups/${g.id}`) && r.request().method() === "PATCH" && r.ok()),
    toggle.click(),
  ]);
  await expect(toggle).toBeChecked();

  await openBalances(page, g.id);
  await expect(debts).toHaveCount(1);
  await expect(debts.first()).toHaveAttribute("data-from", m2);
  await expect(debts.first()).toHaveAttribute("data-to", g.me.id);
  await expect(debts.first()).toHaveAttribute("data-minor", "1000");
});

test("settle up zeroes the balance", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const m1 = g.members[0]!.id;
  await addExpenseApi(page, g.id, uniq("Fuel"), "100000", g.me.id, [g.me.id, m1]);

  await openBalances(page, g.id);
  await expectBalance(page, m1, "INR", "-50000");
  const debt = page.locator(`[data-testid="debt-row"][data-from="${m1}"][data-to="${g.me.id}"]`);
  await debt.getByTestId("debt-settle").click();
  await expect(page.getByTestId("settle-modal")).toBeVisible();
  await expect(page.getByTestId("settle-amount")).toHaveValue("500.00");
  await page.getByTestId("settle-save").click();
  await expect(page.getByTestId("settle-modal")).toBeHidden();

  await openBalances(page, g.id);
  await expectBalance(page, m1, "INR", "0");
  await expectBalance(page, g.me.id, "INR", "0");
  await expect(page.getByTestId("debt-row")).toHaveCount(0);
});
