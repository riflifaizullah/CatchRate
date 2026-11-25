import { expect, test } from '../_shared/fixture.ts';

test('R1/R12 seeded items, initial counter, accessibility, and html lang', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shopping List', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Summary', exact: true })).toBeVisible();

  await expect(page.getByText('3 items remaining (4 units)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Reset filters', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Clear bought', exact: true })).toBeEnabled();

  const rows = page.locator('#items-body tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Whole Milk');
  await expect(rows.nth(0)).toContainText('Dairy');
  await expect(rows.nth(1)).toContainText('Sourdough Bread');
  await expect(rows.nth(2)).toContainText('Bananas');
  await expect(rows.nth(3)).toContainText('Dish Soap');

  await expect(page.getByRole('checkbox', { name: 'Mark Whole Milk as bought', exact: true })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Mark Bananas as bought', exact: true })).toBeChecked();
});

test('R2 add item trims whitespace, resets inputs, updates counter, and persists across reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Item name', exact: true }).fill('  Greek Yogurt  ');
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Dairy');
  await page.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('3');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();

  const row = page.getByRole('row').filter({ hasText: 'Greek Yogurt' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Dairy');
  await expect(row).toContainText('3');
  await expect(page.getByRole('textbox', { name: 'Item name', exact: true })).toHaveValue('');
  await expect(page.getByRole('spinbutton', { name: 'Quantity', exact: true })).toHaveValue('1');
  await expect(page.getByText('4 items remaining (7 units)')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: 'Greek Yogurt' })).toBeVisible();
  await expect(page.getByText('4 items remaining (7 units)')).toBeVisible();
});

test('R3 add item validation boundaries and case-insensitive duplicate rejection', async ({ page }) => {
  await page.goto('/');
  const nameInput = page.getByRole('textbox', { name: 'Item name', exact: true });
  const qtyInput = page.getByRole('spinbutton', { name: 'Quantity', exact: true });
  const addBtn = page.getByRole('button', { name: 'Add item', exact: true });
  const alert = page.getByRole('alert');

  await nameInput.fill('   ');
  await addBtn.click();
  await expect(alert).toHaveText('Item name is required');

  await nameInput.fill('A'.repeat(41));
  await addBtn.click();
  await expect(alert).toHaveText('Item name must be 40 characters or fewer');

  await nameInput.fill('Oats');
  await qtyInput.fill('0');
  await addBtn.click();
  await expect(alert).toHaveText('Quantity must be between 1 and 99');

  await qtyInput.fill('100');
  await addBtn.click();
  await expect(alert).toHaveText('Quantity must be between 1 and 99');

  await nameInput.fill('  whole milk  ');
  await qtyInput.fill('1');
  await addBtn.click();
  await expect(alert).toHaveText('Item already exists');
  await expect(page.locator('#items-body tr')).toHaveCount(4);

  const exact40 = 'C'.repeat(40);
  await nameInput.fill(exact40);
  await qtyInput.fill('1');
  await addBtn.click();
  await expect(page.getByRole('row').filter({ hasText: exact40 })).toBeVisible();
});

test('R4 toggle bought updates singular/plural counter, All items bought, and persists', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('checkbox', { name: 'Mark Whole Milk as bought', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Mark Sourdough Bread as bought', exact: true }).check();
  await expect(page.getByText('1 item remaining (1 unit)')).toBeVisible();

  await page.getByRole('checkbox', { name: 'Mark Dish Soap as bought', exact: true }).check();
  await expect(page.getByText('All items bought')).toBeVisible();

  await page.reload();
  await expect(page.getByText('All items bought')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Mark Dish Soap as bought', exact: true })).toBeChecked();

  await page.getByRole('checkbox', { name: 'Mark Whole Milk as bought', exact: true }).uncheck();
  await expect(page.getByText('1 item remaining (2 units)')).toBeVisible();
});

test('R5 quantity controls enforce bounds 1..99 and persist across reload', async ({ page }) => {
  await page.goto('/');
  const decBread = page.getByRole('button', { name: 'Decrease quantity for Sourdough Bread', exact: true });
  const incBread = page.getByRole('button', { name: 'Increase quantity for Sourdough Bread', exact: true });

  await expect(decBread).toBeDisabled();
  await incBread.click();
  await incBread.click();
  await expect(decBread).toBeEnabled();
  await expect(page.getByText('3 items remaining (6 units)')).toBeVisible();

  await page.reload();
  await expect(page.getByText('3 items remaining (6 units)')).toBeVisible();

  await page.getByRole('textbox', { name: 'Item name', exact: true }).fill('Oranges');
  await page.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('99');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();

  const incOranges = page.getByRole('button', { name: 'Increase quantity for Oranges', exact: true });
  const decOranges = page.getByRole('button', { name: 'Decrease quantity for Oranges', exact: true });
  await expect(incOranges).toBeDisabled();
  await decOranges.click();
  await expect(incOranges).toBeEnabled();
});

test('R6/R11 combined filters, empty state, and reset filters', async ({ page }) => {
  await page.goto('/');
  const allBtn = page.getByRole('button', { name: 'All', exact: true });
  const toBuyBtn = page.getByRole('button', { name: 'To buy', exact: true });
  const boughtBtn = page.getByRole('button', { name: 'Bought', exact: true });
  const resetBtn = page.getByRole('button', { name: 'Reset filters', exact: true });

  await toBuyBtn.click();
  await expect(toBuyBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(allBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#items-body tr')).toHaveCount(3);
  await expect(resetBtn).toBeEnabled();

  await page.getByRole('combobox', { name: 'Category filter', exact: true }).selectOption('Dairy');
  await expect(page.locator('#items-body tr')).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Search items', exact: true }).fill('bread');
  await expect(page.getByText('No matching items')).toBeVisible();

  await resetBtn.click();
  await expect(allBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(resetBtn).toBeDisabled();
  await expect(page.locator('#items-body tr')).toHaveCount(4);

  await boughtBtn.click();
  await expect(page.locator('#items-body tr')).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toBeVisible();
});

test('R7 sorting by name, quantity with tie-break, and added order', async ({ page }) => {
  await page.goto('/');
  const sort = page.getByRole('combobox', { name: 'Sort by', exact: true });
  const names = () => page.locator('#items-body tr td:nth-child(2)').allInnerTexts();

  await sort.selectOption('Name (A-Z)');
  await expect.poll(names).toEqual(['Bananas', 'Dish Soap', 'Sourdough Bread', 'Whole Milk']);

  await sort.selectOption('Quantity (high-low)');
  await expect.poll(names).toEqual(['Bananas', 'Whole Milk', 'Dish Soap', 'Sourdough Bread']);

  await sort.selectOption('Added order');
  await expect.poll(names).toEqual(['Whole Milk', 'Sourdough Bread', 'Bananas', 'Dish Soap']);
});

test('R8/R12 delete single item confirm dialog cancels cleanly and deletes permanently', async ({ page }) => {
  await page.goto('/');
  const milkRow = page.getByRole('row').filter({ hasText: 'Whole Milk' });
  await milkRow.getByRole('button', { name: 'Delete', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Confirm delete', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toContainText('Remove "Whole Milk" from your shopping list?');

  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(milkRow).toBeVisible();

  await milkRow.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(milkRow).toHaveCount(0);
  await expect(page.getByText('2 items remaining (2 units)')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: 'Whole Milk' })).toHaveCount(0);
});

test('R9 clear bought dialog removes only bought items and disables button when none bought', async ({ page }) => {
  await page.goto('/');
  const clearBtn = page.getByRole('button', { name: 'Clear bought', exact: true });
  await clearBtn.click();

  const dialog = page.getByRole('dialog', { name: 'Confirm clear bought', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Remove all bought items?');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toBeVisible();

  await clearBtn.click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Bananas' })).toHaveCount(0);
  await expect(page.locator('#items-body tr')).toHaveCount(3);
  await expect(clearBtn).toBeDisabled();

  await page.reload();
  await expect(clearBtn).toBeDisabled();
  await expect(page.locator('#items-body tr')).toHaveCount(3);
});

test('R10/R12 summary page reflects live localStorage and escapes HTML special characters', async ({ page }) => {
  await page.goto('/');
  const xssName = '<script>alert(1)</script> & Co';
  await page.getByRole('textbox', { name: 'Item name', exact: true }).fill(xssName);
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Produce');
  await page.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Add item', exact: true }).click();

  await expect(page.getByRole('row').filter({ hasText: xssName })).toBeVisible();
  await expect(page.locator('#items-body script')).toHaveCount(0);

  await page.getByRole('link', { name: 'Summary', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/summary');
  await expect(page.getByText('4 items remaining (6 units)')).toBeVisible();

  const produceRow = page.getByRole('row').filter({ hasText: 'Produce' });
  await expect(produceRow.locator('td')).toHaveText(['Produce', '1', '1', '2']);
  const dairyRow = page.getByRole('row').filter({ hasText: 'Dairy' });
  await expect(dairyRow.locator('td')).toHaveText(['Dairy', '1', '0', '2']);

  await page.getByRole('link', { name: 'Shopping List', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: xssName })).toBeVisible();
});
