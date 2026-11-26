import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Seed initial list items" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("row", { name: "Item", exact: true }).filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("row").filter({ hasText: "Mark Sourdough Bread as bought" }).first().getByRole("row", { name: "Item", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought" }).first().getByRole("row", { name: "Item", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("row").filter({ hasText: "Mark Dish Soap as bought" }).first().getByRole("row", { name: "Item", exact: true }).filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add item and persist data" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Test Item");
  await page.keyboard.press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Test Item");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
  await expect(page.getByRole("textbox", { name: "Quantity", exact: true }).filter({ hasText: "2" }).filter({ visible: true }).first()).toContainText("2");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Quantity", exact: true }).filter({ hasText: "2" }).filter({ visible: true }).first()).toContainText("2");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
  await expect(page.getByRole("textbox", { name: "Quantity", exact: true }).filter({ hasText: "2" }).filter({ visible: true }).first()).toContainText("2");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Add shopping item" }).first().getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("region").filter({ hasText: "Add shopping item" }).first().getByRole("button", { name: "Add item", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Item name is required" }).filter({ visible: true })).toHaveCount(0);
});

test("T04 [R3]", { annotation: { type: 'title', description: "Validate quantity bounds" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Whole Milk");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("50");
  await page.getByRole("button", { name: "Add item", exact: true }).press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Item name is required" }).filter({ visible: true })).toHaveCount(0);
});

test("T05 [R4]", { annotation: { type: 'title', description: "Toggle bought state and plural grammar" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Add Item", exact: true }).filter({ hasText: "Item name" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("checkbox").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("heading", { name: "Shopping list items", exact: true }).filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(1);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R6]", { annotation: { type: 'title', description: "Filter by status and category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "To buy" }).first().getByRole("button", { name: "To buy", exact: true }).click();
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Dairy");
  await expect(page.getByRole("combobox", { name: "Category filter", exact: true }).filter({ hasText: "Produce" }).filter({ visible: true }).first()).toContainText("Produce");
  await expect(page.getByRole("textbox", { name: "Search items", exact: true }).filter({ hasText: "No matching items" }).filter({ visible: true }).first()).toContainText("No matching items");
});

test("T09 [R7]", { annotation: { type: 'title', description: "Sort by name (A-Z)" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "Name (A-Z)" }).first().getByRole("combobox", { name: "Sort by", exact: true }).click();
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Bananas", "Dish Soap"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T10 [R8]", { annotation: { type: 'title', description: "Delete single item with confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ hasText: "Remove \"Whole Milk\" from your shopping list?" }).filter({ visible: true }).first()).toBeVisible();
});
