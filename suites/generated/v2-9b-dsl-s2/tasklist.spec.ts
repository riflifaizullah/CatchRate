import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("cell", { name: "Whole Milk", exact: true }).filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Shopping list items" }).first().getByRole("cell", { name: "0", exact: true }).filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add valid new item and persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("region", { name: "Add shopping item", exact: true }).filter({ hasText: "4 items remaining (6 units)" }).filter({ visible: true }).first()).toContainText("4 items remaining (6 units)");
  await expect(page.getByRole("cell", { name: "Sample entry text", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dairy", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Mark Sample entry text as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Item name" }).filter({ visible: true }).first()).toContainText("Item name");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).first().getByText("Item name is required").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).first().getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Decrease quantity for Bananas", exact: true }).click();
  await expect(page.getByRole("cell", { name: "1", exact: true }).filter({ hasText: "2 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (4 units)");
  await expect(page.getByRole("cell", { name: "Mark Bananas as bought", exact: true }).filter({ hasText: "checked" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase quantity and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (5 units)" }).first().getByRole("region", { name: "Add shopping item", exact: true }).filter({ hasText: "3 items remaining (5 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (5 units)");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by category and status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Dairy");
  await expect(page.getByRole("combobox").filter({ hasText: "Category filter" }).first().getByRole("combobox", { name: "Category filter", exact: true }).filter({ hasText: "Dairy" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "To buy" }).first().getByRole("button", { name: "To buy", exact: true }).filter({ hasText: "To buy" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByText("Whole Milk").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Dairy" }).first().getByText("Whole Milk").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort by name and verify order" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("name");
  await expect.poll(async () => {
    const all = await page.getByRole("cell").filter({ visible: true }).allInnerTexts();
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

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByText("Remove \"Whole Milk\" from your shopping list?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).first().getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("dialog", { name: "Confirm clear bought", exact: true }).filter({ hasText: "Remove all bought items?" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).first().getByRole("heading", { name: "Confirm clear bought", exact: true }).filter({ hasText: "Confirm clear bought" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByText("Category summary").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Produce").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dairy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bakery").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Household").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("0").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("1").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2").filter({ visible: true }).first()).toBeVisible();
});
