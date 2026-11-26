import { expect, runSetup, test } from '../_shared/fixture.ts';

test('R1/R12 catalog displays 8 seeded products in order, initial cart count, navigation, and html lang', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Shop', exact: true })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  await expect(nav.getByRole('link', { name: 'Shop', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Cart', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await expect(nav.getByText('Cart items: 0')).toBeVisible();

  await expect(page.locator('tbody tr')).toHaveCount(8);
  await expect(page.locator('tbody tr td:nth-child(1)')).toHaveText([
    'P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08',
  ]);
  await expect(page.locator('tbody tr td:nth-child(2)')).toHaveText([
    'Kopi O Tin',
    'Teh Tarik Pack',
    'Matcha Whisk Set',
    'Pandan Kaya Jar',
    'Artisan Honey',
    'Sambal Chili Paste',
    'Ceramic Mug',
    'Bamboo Cutting Board',
  ]);
  await expect(page.locator('tbody tr td:nth-child(4)')).toHaveText([
    'RM 12.50',
    'RM 14.25',
    'RM 45.00',
    'RM 9.75',
    'RM 35.75',
    'RM 11.50',
    'RM 24.00',
    'RM 55.00',
  ]);
});

test('R2 search and category filter combine with AND, show empty state, and clear filters', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Pantry');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('tbody tr td:nth-child(2)')).toHaveText([
    'Pandan Kaya Jar',
    'Artisan Honey',
    'Sambal Chili Paste',
  ]);

  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('honey');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr td:nth-child(2)')).toHaveText(['Artisan Honey']);

  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('no-such-product');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('No products found');

  await page.getByRole('link', { name: 'Clear filters', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(8);
  await expect(page.getByRole('textbox', { name: 'Search', exact: true })).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toHaveValue('All');
});

test('R3 add to cart redirects with notice, increments count, persists on reload, and enforces max 20', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('row').filter({ hasText: 'Kopi O Tin' }).getByRole('button', { name: 'Add to cart', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/cart');
  await expect(page.getByRole('status')).toHaveText('Added Kopi O Tin to cart');
  await expect(page.getByText('Cart items: 1')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Kopi O Tin' })).toContainText('RM 12.50');

  await page.getByRole('link', { name: 'Continue shopping', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'Kopi O Tin' }).getByRole('button', { name: 'Add to cart', exact: true }).click();
  await expect(page.getByText('Cart items: 2')).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true })).toHaveValue('2');
  await expect(page.getByRole('row').filter({ hasText: 'Kopi O Tin' })).toContainText('RM 25.00');

  await page.reload();
  await expect(page.getByText('Cart items: 2')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Kopi O Tin' })).toContainText('RM 25.00');

  const row = page.getByRole('row').filter({ hasText: 'Kopi O Tin' });
  await row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true }).fill('20');
  await row.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(page.getByText('Cart items: 20')).toBeVisible();

  await page.goto('/');
  await page.getByRole('row').filter({ hasText: 'Kopi O Tin' }).getByRole('button', { name: 'Add to cart', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/cart');
  await expect(page.getByRole('alert')).toHaveText('Maximum quantity is 20 per item');
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true })).toHaveValue('20');
});

test('R4 update cart quantity recalculates totals and validates integer bounds 1..20', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart');
  await expect(page).toHaveURL((u) => u.pathname === '/cart');

  const row = page.getByRole('row').filter({ hasText: 'Kopi O Tin' });
  const qtyInput = row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true });
  const updateBtn = row.getByRole('button', { name: 'Update', exact: true });

  await qtyInput.fill('3');
  await updateBtn.click();
  await expect(page.getByRole('status')).toHaveText('Cart updated');
  await expect(page.getByText('Cart items: 3')).toBeVisible();
  await expect(row).toContainText('RM 37.50');

  const summary = page.getByRole('region', { name: 'Order summary', exact: true });
  await expect(summary.locator('dd')).toHaveText(['RM 37.50', 'RM 0.00', 'RM 8.00', 'RM 45.50']);

  for (const invalid of ['0', '21', '1.5', '']) {
    await qtyInput.fill(invalid);
    await updateBtn.click();
    await expect(page.getByRole('alert')).toHaveText('Quantity must be an integer between 1 and 20');
    await expect(qtyInput).toHaveValue('3');
  }
});

test('R5/R12 remove cart item confirmation dialog cancel vs confirm and empty cart state reset', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart');
  await page.getByRole('textbox', { name: 'Coupon code', exact: true }).fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
  await page.getByRole('combobox', { name: 'Shipping method', exact: true }).selectOption('express');
  await page.getByRole('button', { name: 'Update shipping', exact: true }).click();

  const row = page.getByRole('row').filter({ hasText: 'Kopi O Tin' });
  await row.getByRole('button', { name: 'Remove', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Confirm remove', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toContainText('Remove Kopi O Tin from your cart?');

  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Remove', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Removed Kopi O Tin from cart' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Your cart is empty' })).toBeVisible();
  await expect(page.getByText('Cart items: 0')).toBeVisible();

  // Adding again confirms coupon was cleared and shipping reset to Standard
  await page.getByRole('link', { name: 'Continue shopping', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'Kopi O Tin' }).getByRole('button', { name: 'Add to cart', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Order summary', exact: true });
  await expect(summary.locator('dd')).toHaveText(['RM 12.50', 'RM 0.00', 'RM 8.00', 'RM 20.50']);
  await expect(page.getByRole('combobox', { name: 'Shipping method', exact: true })).toHaveValue('standard');
});

test('R6 coupon validation, case insensitivity, removal, and FLAT15 auto-removal below threshold', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart');
  const codeInput = page.getByRole('textbox', { name: 'Coupon code', exact: true });
  const applyBtn = page.getByRole('button', { name: 'Apply coupon', exact: true });
  const alert = page.getByRole('alert');
  const summary = page.getByRole('region', { name: 'Order summary', exact: true });

  await applyBtn.click();
  await expect(alert).toHaveText('Coupon code is required');

  await codeInput.fill('BOGUS');
  await applyBtn.click();
  await expect(alert).toHaveText('Invalid coupon code');

  await codeInput.fill(' old2025 ');
  await applyBtn.click();
  await expect(alert).toHaveText('Coupon OLD2025 has expired');

  await codeInput.fill('FLAT15');
  await applyBtn.click();
  await expect(alert).toHaveText('Coupon FLAT15 requires a minimum subtotal of RM 60.00');

  await codeInput.fill('save10');
  await applyBtn.click();
  await expect(page.getByRole('status')).toHaveText('Coupon SAVE10 applied');
  await expect(summary.locator('dd')).toHaveText(['RM 12.50', '-RM 1.25', 'RM 8.00', 'RM 19.25']);

  await page.getByRole('button', { name: 'Remove coupon', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Coupon removed');
  await expect(summary.locator('dd')).toHaveText(['RM 12.50', 'RM 0.00', 'RM 8.00', 'RM 20.50']);

  // Raise subtotal to RM 62.50 (5 x RM 12.50) -> FLAT15 valid
  const row = page.getByRole('row').filter({ hasText: 'Kopi O Tin' });
  await row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true }).fill('5');
  await row.getByRole('button', { name: 'Update', exact: true }).click();

  await codeInput.fill('FLAT15');
  await applyBtn.click();
  await expect(page.getByRole('status')).toHaveText('Coupon FLAT15 applied');
  await expect(summary.locator('dd')).toHaveText(['RM 62.50', '-RM 15.00', 'RM 8.00', 'RM 55.50']);

  // Lower subtotal to RM 50.00 (4 x RM 12.50) -> FLAT15 auto-removed
  await row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true }).fill('4');
  await row.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(summary.locator('dd')).toHaveText(['RM 50.00', 'RM 0.00', 'RM 8.00', 'RM 58.00']);
  await expect(page.getByText('Applied coupon: FLAT15')).toHaveCount(0);
});

test('R7/R8 shipping methods, SAVE10 half-up rounding, and free standard shipping threshold before discount', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart'); // Kopi O Tin RM 12.50
  await page.goto('/');
  await page.getByRole('row').filter({ hasText: 'Artisan Honey' }).getByRole('button', { name: 'Add to cart', exact: true }).click();

  const summary = page.getByRole('region', { name: 'Order summary', exact: true });
  // Subtotal RM 48.25, SAVE10 -> 10% = 4.825 -> RM 4.83
  await page.getByRole('textbox', { name: 'Coupon code', exact: true }).fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
  await expect(summary.locator('dd')).toHaveText(['RM 48.25', '-RM 4.83', 'RM 8.00', 'RM 51.42']);

  await page.getByRole('combobox', { name: 'Shipping method', exact: true }).selectOption('express');
  await page.getByRole('button', { name: 'Update shipping', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Shipping updated');
  await expect(summary.locator('dd')).toHaveText(['RM 48.25', '-RM 4.83', 'RM 18.00', 'RM 61.42']);

  await page.getByRole('combobox', { name: 'Shipping method', exact: true }).selectOption('pickup');
  await page.getByRole('button', { name: 'Update shipping', exact: true }).click();
  await expect(summary.locator('dd')).toHaveText(['RM 48.25', '-RM 4.83', 'RM 0.00', 'RM 43.42']);

  // Add Bamboo Cutting Board (RM 55.00) -> subtotal RM 103.25 >= RM 100.00
  await page.goto('/');
  await page.getByRole('row').filter({ hasText: 'Bamboo Cutting Board' }).getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.getByRole('textbox', { name: 'Coupon code', exact: true }).fill('FLAT15');
  await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
  await page.getByRole('combobox', { name: 'Shipping method', exact: true }).selectOption('standard');
  await page.getByRole('button', { name: 'Update shipping', exact: true }).click();

  // Net after FLAT15 is RM 88.25 (< 100), but subtotal before discount is RM 103.25 (>= 100) -> Standard is RM 0.00
  await expect(summary.locator('dd')).toHaveText(['RM 103.25', '-RM 15.00', 'RM 0.00', 'RM 88.25']);
});

test('R9 checkout validation messages and input preservation', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart');
  const name = page.getByRole('textbox', { name: 'Full name', exact: true });
  const address = page.getByRole('textbox', { name: 'Delivery address', exact: true });
  const submit = page.getByRole('button', { name: 'Place order', exact: true });
  const alert = page.getByRole('alert');

  await submit.click();
  await expect(alert).toHaveText('Full name is required');

  await name.fill('A');
  await address.fill('10 Jalan Bukit Bintang, KL');
  await submit.click();
  await expect(alert).toHaveText('Full name must be at least 2 characters');
  await expect(address).toHaveValue('10 Jalan Bukit Bintang, KL');

  await name.fill('N'.repeat(81));
  await submit.click();
  await expect(alert).toHaveText('Full name must be 80 characters or fewer');

  await name.fill('Farah Aziz');
  await address.fill('   ');
  await submit.click();
  await expect(alert).toHaveText('Delivery address is required');
  await expect(name).toHaveValue('Farah Aziz');

  await address.fill('Short str');
  await submit.click();
  await expect(alert).toHaveText('Delivery address must be at least 10 characters');

  await address.fill('A'.repeat(201));
  await submit.click();
  await expect(alert).toHaveText('Delivery address must be 200 characters or fewer');
});

test('R10 place order redirects to confirmation ORD-1002, clears cart, and increments order numbers', async ({ page }) => {
  await runSetup(page, 'kedai', 'withCart');
  const row = page.getByRole('row').filter({ hasText: 'Kopi O Tin' });
  await row.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true }).fill('2');
  await row.getByRole('button', { name: 'Update', exact: true }).click();
  await page.getByRole('textbox', { name: 'Coupon code', exact: true }).fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
  await page.getByRole('combobox', { name: 'Shipping method', exact: true }).selectOption('pickup');
  await page.getByRole('button', { name: 'Update shipping', exact: true }).click();

  await page.getByRole('textbox', { name: 'Full name', exact: true }).fill('Farah Aziz');
  await page.getByRole('textbox', { name: 'Delivery address', exact: true }).fill('22 Jalan Tun Razak, 50400 Kuala Lumpur');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/orders/ORD-1002');
  await expect(page.getByRole('status')).toHaveText('Order placed: ORD-1002');
  await expect(page.getByRole('heading', { name: 'Order ORD-1002', exact: true })).toBeVisible();
  await expect(page.getByText('2026-11-25')).toBeVisible();
  await expect(page.getByText('Farah Aziz')).toBeVisible();
  await expect(page.getByText('RM 22.50')).toBeVisible();
  await expect(page.getByText('Cart items: 0')).toBeVisible();

  await page.getByRole('link', { name: 'Cart', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Your cart is empty');

  // Second order receives ORD-1003
  await page.goto('/');
  await page.getByRole('row').filter({ hasText: 'Ceramic Mug' }).getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.getByRole('textbox', { name: 'Full name', exact: true }).fill('Daniel Lim');
  await page.getByRole('textbox', { name: 'Delivery address', exact: true }).fill('88 Lorong Maarof, 59000 Kuala Lumpur');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/orders/ORD-1003');
  await expect(page.getByRole('heading', { name: 'Order ORD-1003', exact: true })).toBeVisible();
});

test('R11/R12 order history newest first, seeded ORD-1001, 404 unknown order, and HTML escaping', async ({ page }) => {
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Order history', exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr').first()).toContainText('ORD-1001');
  await expect(page.locator('tbody tr').first()).toContainText('Nadia Rahman');
  await expect(page.locator('tbody tr').first()).toContainText('RM 57.00');

  await page.getByRole('link', { name: 'ORD-1001', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/orders/ORD-1001');
  await expect(page.getByRole('heading', { name: 'Order ORD-1001', exact: true })).toBeVisible();

  // HTML escaping on checkout customer name and delivery address
  await runSetup(page, 'kedai', 'withCart');
  const rawName = '<img src=x onerror=alert(1)> & "Ali"';
  const rawAddr = '<b>10 Jalan Ampang</b>, 50450 Kuala Lumpur';
  await page.getByRole('textbox', { name: 'Full name', exact: true }).fill(rawName);
  await page.getByRole('textbox', { name: 'Delivery address', exact: true }).fill(rawAddr);
  await page.getByRole('button', { name: 'Place order', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/orders/ORD-1002');
  await expect(page.getByText(rawName)).toBeVisible();
  await expect(page.getByText(rawAddr)).toBeVisible();
  await expect(page.locator('main img, main b')).toHaveCount(0);

  await page.getByRole('link', { name: 'View order history', exact: true }).click();
  await expect(page.locator('tbody tr td:nth-child(1)')).toHaveText(['ORD-1002', 'ORD-1001']);

  const res = await page.goto('/orders/ORD-9999');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Order not found', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to shop', exact: true })).toBeVisible();
});
