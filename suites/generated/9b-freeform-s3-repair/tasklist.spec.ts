import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and initial counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Bananas' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: 'Mark Bananas as bought' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Dish Soap as bought' })).not.toBeChecked();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Item name').fill('Avocado');
  await page.getByLabel('Category', { exact: true }).selectOption('Produce');
  await page.getByRole('spinbutton', { name: 'Quantity' }).fill('3');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('status')).toContainText('4 items remaining');
  await expect(page.getByLabel('Item name')).toBeEmpty();
  await page.reload();
  await expect(page.getByRole('status')).toContainText('4 items remaining');
  await expect(page.getByRole('row', { name: 'Mark Avocado as bought' })).toHaveCount(1);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name input" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Item name').fill('');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toContainText('Item name is required');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle item bought state and counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' }).check();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (3 units)');
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).toBeChecked();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Verify quantity bounds and button states" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Increase quantity for Whole Milk' })).toBeEnabled();
  await page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Increase quantity for Whole Milk' }).click();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByText('3')).toBeVisible();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Increase quantity for Whole Milk' })).toBeEnabled();
  await page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Increase quantity for Whole Milk' }).click();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByText('4')).toBeVisible();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Increase quantity for Whole Milk' })).toBeDisabled();
  await page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Decrease quantity for Whole Milk' }).click();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByText('3')).toBeVisible();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Decrease quantity for Whole Milk' })).toBeEnabled();
  await page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Decrease quantity for Whole Milk' }).click();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByText('2')).toBeVisible();
  await expect(page.getByRole('row', { name: 'Mark Whole Milk as bought' }).getByRole('button', { name: 'Decrease quantity for Whole Milk' })).toBeDisabled();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply category filter to list" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category filter' }).selectOption('Produce');
  await expect(page.getByRole('status')).toContainText('1 item remaining (1 unit)');
  await expect(page.getByRole('cell', { name: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Whole Milk' })).toBeHidden();
  await expect(page.getByRole('cell', { name: 'Sourdough Bread' })).toBeHidden();
  await expect(page.getByRole('cell', { name: 'Dish Soap' })).toBeHidden();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('combobox', { name: 'Sort by' })).toHaveValue('Added order');
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('Name (A-Z)');
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete single item with confirmation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeVisible();
  await page.getByRole('row', { name: 'Whole Milk' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Remove "Whole Milk" from your shopping list?');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (3 units)');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear all bought items" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Clear bought' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Remove all bought items?');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto('/summary');
  await expect(page.getByRole('heading', { name: 'Category Summary' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Produce' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Dairy' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Bakery' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Household' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Produce' }).getByRole('cell', { name: 'To buy' })).toHaveText('0');
  await expect(page.getByRole('row', { name: 'Produce' }).getByRole('cell', { name: 'Bought' })).toHaveText('1');
  await expect(page.getByRole('row', { name: 'Produce' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('0');
  await expect(page.getByRole('row', { name: 'Dairy' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row', { name: 'Dairy' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row', { name: 'Dairy' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('2');
  await expect(page.getByRole('row', { name: 'Bakery' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row', { name: 'Bakery' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row', { name: 'Bakery' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('1');
  await expect(page.getByRole('row', { name: 'Household' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row', { name: 'Household' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row', { name: 'Household' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('1');
});
