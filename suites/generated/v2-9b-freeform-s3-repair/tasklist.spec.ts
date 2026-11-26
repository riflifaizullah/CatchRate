import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item with persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("4 items remaining (6 units)");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true })).toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Dairy");
  await expect(page.getByRole("cell", { name: "Sample entry text", exact: true })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Item name is required");
  await expect(page.getByRole("alert")).toHaveText("Item name is required");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Item name" })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase quantity and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("3 items remaining (5 units)");
  await expect(page.getByRole("cell", { name: "Decrease quantity for Whole Milk 3 Increase quantity for Whole Milk" })).toContainText("3");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter items by category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Produce");
  await expect(page.getByRole("status")).toContainText("1 items remaining (1 unit)");
  await expect(page.getByRole("table", { name: "Shopping list items" })).toHaveCount(1);
  await expect(page.getByRole("combobox", { name: "Category filter", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Reset filters" })).toBeEnabled();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("name");
  await expect(page.getByRole("combobox", { name: "Sort by", exact: true })).toHaveValue("name");
  await expect(page.getByRole("row", { name: "Mark Bananas as bought Bananas Produce Decrease quantity for Bananas 6 Increase quantity for Bananas Delete" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Mark Dish Soap as bought Dish Soap Household Decrease quantity for Dish Soap 1 Increase quantity for Dish Soap Delete" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Mark Sourdough Bread as bought Sourdough Bread Bakery Decrease quantity for Sourdough Bread 1 Increase quantity for Sourdough Bread Delete" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Mark Whole Milk as bought Whole Milk Dairy Decrease quantity for Whole Milk 2 Increase quantity for Whole Milk Delete" })).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Confirm deletion of single item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm delete" })).toBeVisible();
  await expect(page.getByText('Remove "Whole Milk" from your shopping list?')).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear all bought items" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm clear bought" })).toBeVisible();
  await expect(page.getByText("Remove all bought items?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("3 items remaining (4 units)");
  await expect(page.getByRole("button", { name: "To buy", exact: true })).toBeChecked();
  await expect(page.getByRole("button", { name: "All" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Bought" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Summary" })).toBeVisible();
});
