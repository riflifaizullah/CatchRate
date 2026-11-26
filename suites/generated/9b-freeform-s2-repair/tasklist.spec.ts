import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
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
  await expect(page.getByRole('spinbutton', { name: 'Whole Milk' })).toHaveValue('2');
  await expect(page.getByRole('spinbutton', { name: 'Sourdough Bread' })).toHaveValue('1');
  await expect(page.getByRole('spinbutton', { name: 'Bananas' })).toHaveValue('6');
  await expect(page.getByRole('spinbutton', { name: 'Dish Soap' })).toHaveValue('1');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add valid item and persist" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Item name').fill('Honey');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Produce');
  await page.getByRole('spinbutton', { name: 'Quantity' }).fill('3');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('status')).toContainText('4 items remaining');
  await expect(page.getByLabel('Item name')).toHaveValue('');
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('4 items remaining');
  await expect(page.getByRole('row', { name: 'Mark Honey as bought' })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty name error" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Item name').fill('');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toContainText('Item name is required');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and counter" } }, async ({ page }) => {
  await page.goto('/');
  const checkboxWholeMilk = page.getByRole('row', { name: 'Whole Milk' }).getByRole('checkbox', { name: 'Mark Whole Milk as bought' });
  await checkboxWholeMilk.check();
  await expect(page.getByRole('status')).toHaveText('2 items remaining (4 units)');
  const checkboxBananas = page.getByRole('row', { name: 'Bananas' }).getByRole('checkbox', { name: 'Mark Bananas as bought' });
  await checkboxBananas.check();
  await expect(page.getByRole('status')).toHaveText('All items bought');
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by category" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category filter' }).selectOption('Dairy');
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeHidden();
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeHidden();
  await page.getByRole('combobox', { name: 'Category filter' }).selectOption('Produce');
  await expect(page.getByRole('row', { name: 'Bananas' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toBeHidden();
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toBeHidden();
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toBeHidden();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort by name" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('Name (A-Z)');
  await expect(page.getByRole('row', { name: 'Bananas' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Dish Soap' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'Sourdough Bread' })).toHaveCount(1);
  await expect(page.getByRole('row').first().getByText('Bananas')).toBeVisible();
  await expect(page.getByRole('row').last().getByText('Sourdough Bread')).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 items remaining (4 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toHaveCount(1);
  const wholeMilkRow = page.getByRole('row', { name: 'Whole Milk' }).first();
  const deleteButton = wholeMilkRow.getByRole('button', { name: 'Delete' });
  await deleteButton.click();
  await expect(page.getByRole('dialog', { name: 'Confirm delete' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Confirm delete' })).toContainText('Remove "Whole Milk" from your shopping list?');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog', { name: 'Confirm delete' })).toBeHidden();
  await expect(page.getByRole('status')).toContainText('2 items remaining (3 units)');
  await expect(page.getByRole('row', { name: 'Whole Milk' })).toHaveCount(0);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Clear bought' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Remove all bought items?');
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('No items remaining');
  await expect(page.getByRole('status')).toContainText('(0 units)');
  await expect(page.getByRole('row')).toHaveCount(2);
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto('/summary');
  await expect(page.getByRole('heading', { name: 'Category Summary' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  const produceRow = page.getByRole('row').filter({ hasText: 'Produce' });
  await expect(produceRow.getByRole('cell').nth(1)).toHaveText('0');
  await expect(produceRow.getByRole('cell').nth(2)).toHaveText('1');
  await expect(produceRow.getByRole('cell').nth(3)).toHaveText('0');
  const dairyRow = page.getByRole('row').filter({ hasText: 'Dairy' });
  await expect(dairyRow.getByRole('cell').nth(1)).toHaveText('1');
  await expect(dairyRow.getByRole('cell').nth(2)).toHaveText('0');
  await expect(dairyRow.getByRole('cell').nth(3)).toHaveText('2');
  const bakeryRow = page.getByRole('row').filter({ hasText: 'Bakery' });
  await expect(bakeryRow.getByRole('cell').nth(1)).toHaveText('1');
  await expect(bakeryRow.getByRole('cell').nth(2)).toHaveText('0');
  await expect(bakeryRow.getByRole('cell').nth(3)).toHaveText('1');
  const householdRow = page.getByRole('row').filter({ hasText: 'Household' });
  await expect(householdRow.getByRole('cell').nth(1)).toHaveText('1');
  await expect(householdRow.getByRole('cell').nth(2)).toHaveText('0');
  await expect(householdRow.getByRole('cell').nth(3)).toHaveText('1');
});
