import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('row').nth(0)).toContainText('Whole Milk');
  await expect(page.getByRole('row').nth(1)).toContainText('Sourdough Bread');
  await expect(page.getByRole('row').nth(2)).toContainText('Bananas');
  await expect(page.getByRole('row').nth(3)).toContainText('Dish Soap');
});

test("T02 [R3]", { annotation: { type: 'title', description: "Test add item validation" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Item name' }).fill('');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toHaveText('Item name is required');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Verify quantity bounds" } }, async ({ page }) => {
  await page.goto('/');
  const itemRow = page.getByRole('row').filter({ hasText: 'Whole Milk' });
  const decreaseBtn = itemRow.getByRole('button', { name: 'Decrease quantity for Whole Milk' });
  await expect(decreaseBtn).toBeDisabled();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify category filter" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category filter' }).selectOption('Produce');
  await expect(page.getByText('Produce')).toHaveCount(3);
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toHaveCount(1);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Verify clear bought modal" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  const clearBoughtButton = page.getByRole('button', { name: 'Clear bought' });
  await clearBoughtButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Confirm clear bought' })).toHaveText('Remove all bought items?');
  await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify summary page display" } }, async ({ page }) => {
  await page.goto('/summary');
  const statusBar = page.getByRole('status');
  await expect(statusBar).toHaveText('3 items remaining (4 units)');
  const table = page.getByRole('table', { name: 'Category summary' });
  const firstRow = table.getByRole('row').nth(1);
  await expect(firstRow.getByRole('cell')).toContainText('Produce');
  await expect(firstRow.getByRole('cell', { exact: true })).toHaveText('0');
  await expect(firstRow.getByRole('cell', { exact: true })).toHaveText('1');
  await expect(firstRow.getByRole('cell', { exact: true })).toHaveText('0');
  const secondRow = table.getByRole('row').nth(2);
  await expect(secondRow.getByRole('cell')).toContainText('Dairy');
  await expect(secondRow.getByRole('cell', { exact: true })).toHaveText('1');
  await expect(secondRow.getByRole('cell', { exact: true })).toHaveText('0');
  await expect(secondRow.getByRole('cell', { exact: true })).toHaveText('2');
  const thirdRow = table.getByRole('row').nth(3);
  await expect(thirdRow.getByRole('cell')).toContainText('Bakery');
  await expect(thirdRow.getByRole('cell', { exact: true })).toHaveText('1');
  await expect(thirdRow.getByRole('cell', { exact: true })).toHaveText('0');
  await expect(thirdRow.getByRole('cell', { exact: true })).toHaveText('1');
  const fourthRow = table.getByRole('row').nth(4);
  await expect(fourthRow.getByRole('cell')).toContainText('Household');
  await expect(fourthRow.getByRole('cell', { exact: true })).toHaveText('1');
  await expect(fourthRow.getByRole('cell', { exact: true })).toHaveText('0');
  await expect(fourthRow.getByRole('cell', { exact: true })).toHaveText('1');
});
