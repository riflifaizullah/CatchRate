import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' }).getByRole('cell').filter({ hasText: 'Dairy' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' }).getByRole('cell').filter({ hasText: 'Bakery' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' }).getByRole('cell').filter({ hasText: 'Produce' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' }).getByRole('cell').filter({ hasText: 'Household' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' }).getByRole('cell').filter({ hasText: '2' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' }).getByRole('cell').filter({ hasText: '1' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' }).getByRole('cell').filter({ hasText: '6' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' }).getByRole('cell').filter({ hasText: '1' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('alert')).toContainText('Item name is required');

  const nameInput = page.getByLabel('Item name');
  await nameInput.fill('Test Item');
  const categorySelect = page.getByRole('combobox', { name: 'Category' });
  await categorySelect.selectOption('Dairy');
  const quantitySpin = page.getByRole('spinbutton', { name: 'Quantity' });
  await quantitySpin.fill('5');
  await page.getByRole('button', { name: 'Add item' }).click();

  await expect(page.getByRole('alert')).not.toBeVisible();

  await expect(page.getByRole('row')).toHaveCount(5);
  await expect(page.getByRole('row').nth(4)).toContainText('Test Item');
  await expect(page.getByRole('row').nth(4)).toHaveValue('Dairy');
  await expect(page.getByRole('row').nth(4)).toHaveValue('5');
  await expect(page.getByRole('row').nth(4)).toHaveCount(1);

  const statusBar = page.getByRole('status');
  await expect(statusBar).toHaveText('4 items remaining (5 units)');

  const nameField = page.getByLabel('Item name');
  await expect(nameField).toBeEmpty();

  const quantityField = page.getByRole('spinbutton', { name: 'Quantity' });
  await expect(quantityField).toHaveValue('1');

  await page.reload();

  await expect(page.getByRole('row')).toHaveCount(5);
  await expect(page.getByRole('row').nth(4)).toContainText('Test Item');
  await expect(page.getByRole('row').nth(4)).toHaveValue('Dairy');
  await expect(page.getByRole('row').nth(4)).toHaveValue('5');

  const statusBarReloaded = page.getByRole('status');
  await expect(statusBarReloaded).toHaveText('4 items remaining (5 units)');
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole('alert')).toHaveText('Item name is required');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');

  const wholeMilkCheckbox = page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' });

  await wholeMilkCheckbox.check();

  await expect(page.getByRole('status')).toContainText('2 items remaining (3 units)');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Decrease quantity to minimum" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL('/');

  await expect(page.getByRole('status')).toContainText('3 items remaining (3 units)');

  const wholeMilkRow = page.getByRole('row').filter({ hasText: 'Whole Milk' });

  const wholeMilkDecreaseBtn = wholeMilkRow.getByRole('button', { name: 'Decrease quantity for Whole Milk' });

  await expect(wholeMilkDecreaseBtn).toBeDisabled();

  const wholeMilkQuantityCell = wholeMilkRow.locator('text=1');

  await expect(wholeMilkQuantityCell).toHaveValue('1');

  await expect(wholeMilkRow.getByRole('button', { name: 'Increase quantity for Whole Milk' })).toBeEnabled();

  await expect(wholeMilkRow.getByRole('cell', { name: 'Dairy' })).toHaveValue('Dairy');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('Name (A-Z)');
  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('row').nth(0)).toContainText('Bananas');
  await expect(page.getByRole('row').nth(1)).toContainText('Dish Soap');
  await expect(page.getByRole('row').nth(2)).toContainText('Whole Milk');
  await expect(page.getByRole('row').nth(3)).toContainText('Sourdough Bread');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation dialog" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL('/');

  await page.getByRole('button', { name: 'Delete' }).filter({ hasText: 'Whole Milk' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await expect(dialog.getByText('Remove "Whole Milk" from your shopping list?')).toHaveText('Remove "Whole Milk" from your shopping list?');

  await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items modal" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole('button', { name: 'Clear bought' })).toBeEnabled();
  await page.getByRole('button', { name: 'Clear bought' }).click();
  await expect(page.getByRole('dialog', { name: 'Confirm clear bought' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Confirm clear bought' })).toContainText('Remove all bought items?');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto('/summary');
  await expect(page.getByRole('heading', { name: 'Category Summary' })).toBeVisible();
  await expect(page.getByRole('status', { name: '3 items remaining (4 units)' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Category summary' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Produce 0 1 0' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Dairy 1 0 2' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Bakery 1 0 1' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Household 1 0 1' })).toHaveCount(1);
});
