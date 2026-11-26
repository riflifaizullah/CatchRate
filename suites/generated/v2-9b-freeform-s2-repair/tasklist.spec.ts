import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Bananas as bought' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Dish Soap as bought' })).not.toBeChecked();
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('2');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('6');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add valid new item and persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("4 items remaining (6 units)");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Dairy");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("cell", { name: "Sample entry text", exact: true })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Item name is required');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Item name' })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Add item' })).toBeEnabled();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Decrease quantity for Bananas", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("3 items remaining (4 units)");
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought" })).toBeChecked();
  await expect(page.getByText("Bananas")).toBeVisible();
  await expect(page.getByText("5")).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase quantity and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("3 items remaining (5 units)");
  await expect(page.getByRole("cell", { name: "Decrease quantity for Whole Milk 3 Increase quantity for Whole Milk" })).toContainText("3");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by category and status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Dairy");
  await expect(page.getByRole("status")).toContainText("1 item remaining (1 unit)");
  await expect(page.getByRole("table", { name: "Shopping list items" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "To buy" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "All" })).toBeEnabled();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm delete" })).toBeVisible();
  await expect(page.getByRole("paragraph")).toContainText("Remove \"Whole Milk\" from your shopping list?");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" })).toHaveCount(1);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm clear bought" })).toBeVisible();
  await expect(page.getByText("Remove all bought items?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});
