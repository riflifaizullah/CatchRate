import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and initial counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("4 items remaining (6 units)");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true })).toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Dairy");
  await expect(page.getByRole("button", { name: "Add item", exact: true })).toBeEnabled();
  await expect(page.getByRole("row", { name: "Mark Sample entry text as bought" })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Item name is required");
  await expect(page.getByRole("textbox", { name: "Item name" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add item", exact: true })).toBeEnabled();
  await expect(page.getByRole("table")).toHaveCount(1);
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (4 units)');
  await expect(page.getByRole('checkbox', { name: 'Mark Bananas as bought' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought' })).not.toBeChecked();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase item quantity to upper bound" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Dish Soap", exact: true }).click();
  await expect(page.getByRole('status')).toContainText('3 items remaining (5 units)');
  await expect(page.getByRole('button', { name: 'Increase quantity for Dish Soap' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Decrease quantity for Dish Soap' })).toBeEnabled();
  await expect(page.getByRole('cell', { name: 'Dish Soap' })).toContainText('2');
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by 'To buy' status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole('button', { name: 'To buy', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'All', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Bought', exact: true })).toBeDisabled();
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeHidden();
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toBeHidden();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("name");
  await expect(page.getByRole('cell', { name: 'Bananas', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Dish Soap', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Sourdough Bread', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Whole Milk', exact: true })).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Confirm deletion of single item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Remove "Whole Milk" from your shopping list?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Whole Milk')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('2 items remaining');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page for category counts" } }, async ({ page }) => {
  await page.goto('/summary');
  await expect(page.getByRole('status')).toContainText('items remaining');
  await expect(page.getByRole('cell', { name: 'Produce' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Dairy' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Bakery' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Household' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '0' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '1' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '2' })).toBeVisible();
});
