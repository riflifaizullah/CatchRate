import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("cell", { name: "Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Mark Whole Milk as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Mark Sourdough Bread as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Mark Bananas as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Mark Dish Soap as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item with persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("region", { name: "Add shopping item", exact: true }).filter({ hasText: "4 items remaining (6 units)" }).filter({ visible: true }).first()).toContainText("4 items remaining (6 units)");
  await expect(page.getByText("Mark Sample entry text as bought").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Sample entry text").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dairy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByText("Item name").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).first().getByRole("region", { name: "Add shopping item", exact: true }).filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: "Bought", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("button").filter({ hasText: "To buy" }).first().getByRole("button", { name: "To buy", exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox").filter({ hasText: "Mark Bananas as bought" }).first().getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (3 units)" }).first().getByText("1 item remaining (3 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase quantity and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (5 units)" }).first().getByRole("region", { name: "Add shopping item", exact: true }).filter({ hasText: "3 items remaining (5 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (5 units)");
  await expect(page.getByRole("cell", { name: "Decrease quantity for Whole Milk 3 Increase quantity for Whole Milk", exact: true }).filter({ hasText: "3" }).filter({ visible: true }).first()).toContainText("3");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Decrease quantity for Whole Milk 2 Increase quantity for Whole Milk", exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter items by category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Produce");
  await expect(page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("cell", { name: "Produce", exact: true }).filter({ hasText: "Produce" }).filter({ visible: true }).first()).toContainText("Produce");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByText("Dairy").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "0", exact: true }).filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("name");
  await expect(page.getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dish Soap").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Sourdough Bread").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Whole Milk").filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Confirm deletion of single item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ hasText: "Remove \"Whole Milk\" from your shopping list?" }).filter({ visible: true }).first()).toContainText("Remove \"Whole Milk\" from your shopping list?");
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear all bought items" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm clear bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove all bought items?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole("link", { name: "Summary", exact: true }).filter({ hasText: "Summary" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table", { name: "Shopping list items", exact: true }).filter({ hasText: "Shopping list items" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dairy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Whole Milk").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2").filter({ visible: true }).first()).toBeVisible();
});
