import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and counter" } }, async ({ page }) => {
  await page.goto('/');
  const statusBar = page.getByRole('status');
  const wholeMilkRow = page.getByRole('row').filter({ hasText: 'Whole Milk' }).first();
  const sourdoughRow = page.getByRole('row').filter({ hasText: 'Sourdough Bread' }).first();
  const bananasRow = page.getByRole('row').filter({ hasText: 'Bananas' }).first();
  const dishSoapRow = page.getByRole('row').filter({ hasText: 'Dish Soap' }).first();
  await expect(statusBar).toHaveText('3 items remaining (4 units)');
  await expect(wholeMilkRow.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).toBeChecked(false);
  await expect(wholeMilkRow.getByRole('textbox').filter({ hasText: 'Whole Milk' })).toHaveValue('Whole Milk');
  await expect(wholeMilkRow.getByRole('button', { name: 'Decrease quantity for Whole Milk' })).toBeDisabled();
  await expect(wholeMilkRow.getByRole('button', { name: 'Increase quantity for Whole Milk' })).toBeEnabled();
  await expect(wholeMilkRow.getByRole('button', { name: 'Delete' })).toBeEnabled();
  await expect(sourdoughRow.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought' })).toBeChecked(false);
  await expect(sourdoughRow.getByRole('textbox').filter({ hasText: 'Sourdough Bread' })).toHaveValue('Sourdough Bread');
  await expect(sourdoughRow.getByRole('button', { name: 'Decrease quantity for Sourdough Bread' })).toBeDisabled();
  await expect(sourdoughRow.getByRole('button', { name: 'Increase quantity for Sourdough Bread' })).toBeEnabled();
  await expect(sourdoughRow.getByRole('button', { name: 'Delete' })).toBeEnabled();
  await expect(bananasRow.getByRole('checkbox', { name: 'Mark Bananas as bought' })).toBeChecked(true);
  await expect(bananasRow.getByRole('textbox').filter({ hasText: 'Bananas' })).toHaveValue('Bananas');
  await expect(bananasRow.getByRole('button', { name: 'Decrease quantity for Bananas' })).toBeEnabled();
  await expect(bananasRow.getByRole('button', { name: 'Increase quantity for Bananas' })).toBeDisabled();
  await expect(bananasRow.getByRole('button', { name: 'Delete' })).toBeEnabled();
  await expect(dishSoapRow.getByRole('checkbox', { name: 'Mark Dish Soap as bought' })).toBeChecked(false);
  await expect(dishSoapRow.getByRole('textbox').filter({ hasText: 'Dish Soap' })).toHaveValue('Dish Soap');
  await expect(dishSoapRow.getByRole('button', { name: 'Decrease quantity for Dish Soap' })).toBeDisabled();
  await expect(dishSoapRow.getByRole('button', { name: 'Increase quantity for Dish Soap' })).toBeEnabled();
  await expect(dishSoapRow.getByRole('button', { name: 'Delete' })).toBeEnabled();
});

test("T02 [R3]", { annotation: { type: 'title', description: "Test empty name validation" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Item name' }).fill('');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toHaveText('Item name is required');
});

test("T03 [R3]", { annotation: { type: 'title', description: "Test duplicate item validation" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Item name' }).fill('Whole Milk');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toContainText('Item already exists');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle item bought state" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' }).check();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (4 units)');
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (4 units)');
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter items by status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole('button', { name: 'To buy' }).click();
  await expect(page.getByRole('status')).toContainText('1 item remaining (3 units)');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole('combobox', { name: 'Sort by', exact: true }).selectOption('Name (A-Z)');
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items with modal" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole('button', { name: 'Clear bought' })).toBeEnabled();
  const clearBoughtBtn = page.getByRole('button', { name: 'Clear bought' });
  await clearBoughtBtn.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Remove all bought items?')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Clear bought' })).toBeDisabled();
});
