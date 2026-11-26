import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and initial counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("cell", { name: "Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "0", exact: true }).filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "4 items remaining (6 units)" }).first().getByText("4 items remaining (6 units)").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Sample entry text" }).first().getByText("Sample entry text").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Item name", exact: true })).toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Sample entry text as bought", exact: true })).toBeChecked({ checked: false });
  await expect(page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("row")).toHaveCount(4);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByText("Item name is required").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole("checkbox").filter({ hasText: "Mark Bananas as bought" }).first().getByRole("cell", { name: "Mark Bananas as bought", exact: true }).filter({ hasText: "checked" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Items", exact: true }).filter({ hasText: "2 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (4 units)");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase item quantity to upper bound" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Dish Soap", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (5 units)" }).first().getByText("3 items remaining (5 units)").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "2" }).first().getByRole("cell", { name: "2", exact: true })).toHaveValue("2");
  await expect(page.getByRole("checkbox").filter({ hasText: "Mark Dish Soap as bought" }).first().getByRole("cell", { name: "Mark Dish Soap as bought", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("button").filter({ hasText: "Increase quantity for Dish Soap" }).first().getByRole("button", { name: "Increase quantity for Dish Soap", exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("button").filter({ hasText: "Decrease quantity for Dish Soap" }).first().getByRole("button", { name: "Decrease quantity for Dish Soap", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by 'To buy' status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole("button").filter({ hasText: "To buy" }).first().getByRole("button", { name: "To buy", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "Bananas" }).first().getByRole("cell", { name: "Bananas", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("name");
  await expect.poll(async () => {
    const all = await page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Bananas", "Dish Soap", "Sourdough Bread", "Whole Milk"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T08 [R8]", { annotation: { type: 'title', description: "Confirm deletion of single item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove \"Whole Milk\" from your shopping list?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear all bought items" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("dialog", { name: "Confirm clear bought", exact: true }).filter({ hasText: "Remove all bought items?" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought" }).first().getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("row").filter({ hasText: "Mark Dish Soap as bought" }).first().getByRole("checkbox", { name: "Mark Dish Soap as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true })).toBeChecked({ checked: true });
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page for category counts" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("region", { name: "Category breakdown", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table", { name: "Category summary", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Produce").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dairy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bakery").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Household").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("0").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("1").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});
