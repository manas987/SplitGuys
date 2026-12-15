import { expect, test, type Page } from "@playwright/test";
import { expectBalance, makeGroup, openBalances, uniq } from "./helpers";

// Every case: alice (A) + two invited members (M1, M2), INR, alice pays ₹300.00 unless noted.
type Case = {
  type: "equal" | "exact" | "percent" | "shares" | "adjustment";
  inputs?: [string, string, string]; // per A, M1, M2 (typed into split-value-<userId>)
  nets: [string, string, string];
};

const cases: Case[] = [
  { type: "equal", nets: ["20000", "-10000", "-10000"] },
  { type: "exact", inputs: ["50.00", "100.00", "150.00"], nets: ["25000", "-10000", "-15000"] },
  { type: "percent", inputs: ["50", "30", "20"], nets: ["15000", "-9000", "-6000"] },
  { type: "shares", inputs: ["2", "1", "1"], nets: ["15000", "-7500", "-7500"] },
  // rest = 300 - 60 = 240 → 80 each; M1 owes 80 + 60
  { type: "adjustment", inputs: ["0", "60.00", "0"], nets: ["22000", "-14000", "-8000"] },
];

async function openAdd(page: Page, groupId: string, description: string, amount: string) {
  await page.goto(`/groups/${groupId}?add=1&groupId=${groupId}`);
  await expect(page.getByTestId("add-expense-modal")).toBeVisible();
  await page.getByTestId("expense-description").fill(description);
  await page.getByTestId("expense-amount").fill(amount);
}

async function save(page: Page, description: string) {
  await page.getByTestId("expense-save").click();
  await expect(page.getByTestId("add-expense-modal")).toBeHidden();
  await expect(page.getByTestId(`expense-row-${description}`)).toBeVisible();
}

for (const c of cases) {
  test(`${c.type} split shows the right balances`, async ({ page }) => {
    const g = await makeGroup(page, 2);
    const ids = [g.me.id, g.members[0]!.id, g.members[1]!.id];
    const description = uniq(`${c.type} dinner`);

    await openAdd(page, g.id, description, "300.00");
    await page.getByTestId(`split-mode-${c.type}`).click();
    if (c.inputs) {
      for (const [i, v] of c.inputs.entries()) await page.getByTestId(`split-value-${ids[i]}`).fill(v);
    }
    await expect(page.getByTestId("expense-save")).toBeEnabled();
    await save(page, description);

    await openBalances(page, g.id);
    for (const [i, net] of c.nets.entries()) await expectBalance(page, ids[i]!, "INR", net);
  });
}

test("split editor blocks save while the split doesn't add up", async ({ page }) => {
  const g = await makeGroup(page, 2);
  await openAdd(page, g.id, uniq("bad exact"), "300.00");
  await page.getByTestId("split-mode-exact").click();
  await page.getByTestId(`split-value-${g.me.id}`).fill("100.00");
  await page.getByTestId(`split-value-${g.members[0]!.id}`).fill("100.00");
  await page.getByTestId(`split-value-${g.members[1]!.id}`).fill("0");
  await expect(page.getByTestId("split-remaining")).toBeVisible();
  await expect(page.getByTestId("expense-save")).toBeDisabled();
});

test("multi-payer expense: A paid 200, M1 paid 100, equal 3 ways", async ({ page }) => {
  const g = await makeGroup(page, 2);
  const [m1, m2] = [g.members[0]!.id, g.members[1]!.id];
  const description = uniq("multi-payer");

  await openAdd(page, g.id, description, "300.00");
  await page.getByTestId("payer-multi-toggle").click();
  await page.getByTestId(`payer-amount-${g.me.id}`).fill("200.00");
  await page.getByTestId(`payer-amount-${m1}`).fill("100.00");
  await page.getByTestId(`payer-amount-${m2}`).fill("0");
  await save(page, description);

  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "10000");
  await expectBalance(page, m1, "INR", "0");
  await expectBalance(page, m2, "INR", "-10000");
});

test("single payer other than me", async ({ page }) => {
  const g = await makeGroup(page, 1);
  const m1 = g.members[0]!.id;
  const description = uniq("m1 paid");

  await openAdd(page, g.id, description, "100.00");
  await page.getByTestId("payer-select").click();
  await page.locator(`[role=option][data-value="${m1}"]`).click();
  await save(page, description);

  await openBalances(page, g.id);
  await expectBalance(page, g.me.id, "INR", "-5000");
  await expectBalance(page, m1, "INR", "5000");
});
