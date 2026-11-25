import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and initial counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Bananas' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Bananas as bought' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Dish Soap as bought' })).not.toBeChecked();
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await page.getByLabel('Item name').fill('   Fresh Apples   ');
  await expect(page.getByLabel('Item name')).toHaveValue('Fresh Apples');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Produce');
  await expect(page.getByRole('combobox', { name: 'Category' })).toHaveValue('Produce');
  await page.getByRole('spinbutton', { name: 'Quantity' }).fill('3');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('3');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('status')).toContainText('4 items remaining (7 units)');
  await expect(page.getByLabel('Item name')).toHaveValue('');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('4 items remaining (7 units)');
  await expect(page.getByRole('row').filter({ hasText: 'Fresh Apples' })).toHaveCount(1);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Item name').fill('');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toContainText('Item name is required');
});

test("T04 [R3]", { annotation: { type: 'title', description: "Validate duplicate item name error" } }, async ({ page }) => {
  await page.goto('/');
  const itemNameInput = page.getByLabel('Item name');
  await itemNameInput.fill('whole milk');
  await page.getByRole('button', { name: 'Add item' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toHaveText('Item already exists');
});

test("T05 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  const milkCheckbox = page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' });
  await expect(milkCheckbox).not.toBeChecked();
  await milkCheckbox.click();
  await expect(milkCheckbox).toBeChecked();
  await expect(page.getByRole('status')).toContainText('2 items remaining (2 units)');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought' })).toBeChecked();
  await expect(page.getByRole('status')).toContainText('2 items remaining (2 units)');
});

test("T06 [R5]", { annotation: { type: 'title', description: "Decrease quantity and verify bounds" } }, async ({ page }) => {
  await page.goto('/');
  const decreaseButton = page.getByRole('button', { name: 'Decrease quantity for Whole Milk' });
  await expect(decreaseButton).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('3 items remaining (3 units)');
  await page.getByRole('button', { name: 'Increase quantity for Whole Milk' }).click();
  await expect(decreaseButton).toBeEnabled();
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await page.getByRole('button', { name: 'Decrease quantity for Whole Milk' }).click();
  await expect(decreaseButton).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('3 items remaining (3 units)');
});

test("T07 [R6]", { annotation: { type: 'title', description: "Apply category filter and verify results" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category filter' }).selectOption('Dairy');
  await expect(page.getByRole('row', { name: 'Dairy' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Sourdough Bread' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Dish Soap' })).toHaveCount(0);
});

test("T09 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation modal" } }, async ({ page }) => {
  await page.goto('/');
  const deleteButton = page.getByRole('button', { name: 'Delete' }).first();
  await deleteButton.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Remove "Whole Milk" from your shopping list?');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('2 items remaining');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto('/summary');
  await expect(page.getByRole('heading', { name: 'Category Summary' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await expect(page.getByRole('row')).toHaveCount(5);
  await expect(page.getByRole('row').filter({ hasText: 'Produce' }).getByRole('cell', { name: 'To buy' })).toHaveText('0');
  await expect(page.getByRole('row').filter({ hasText: 'Produce' }).getByRole('cell', { name: 'Bought' })).toHaveText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Produce' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('0');
  await expect(page.getByRole('row').filter({ hasText: 'Dairy' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Dairy' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row').filter({ hasText: 'Dairy' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('2');
  await expect(page.getByRole('row').filter({ hasText: 'Bakery' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Bakery' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row').filter({ hasText: 'Bakery' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Household' }).getByRole('cell', { name: 'To buy' })).toHaveText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Household' }).getByRole('cell', { name: 'Bought' })).toHaveText('0');
  await expect(page.getByRole('row').filter({ hasText: 'Household' }).getByRole('cell', { name: 'Remaining units' })).toHaveText('1');
});
