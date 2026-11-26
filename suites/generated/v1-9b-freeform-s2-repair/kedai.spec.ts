import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog and navigation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Cart' })).toHaveAttribute('href', '/cart');
  await expect(page.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
  await expect(page.getByText('Cart items: 0')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'P01' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P02' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P03' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P04' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P05' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P06' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P07' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'P08' })).toHaveCount(1);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify search and category filter application" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Search').fill('Sample entry text');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Drinks');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('status')).toContainText('No products found');
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirect" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByRole('status')).toContainText('Added Kopi O Tin to cart');
  await expect(page.getByRole('navigation')).toHaveText('Shop\nCart\nOrders\nCart items: 1');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid integer" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' }).fill('5');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Cart updated');
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' })).toHaveValue('5');
  await expect(page.getByRole('cell', { name: 'RM 62.50' })).toHaveText('RM 62.50');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove cart item via confirmation modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('row', { name: 'Kopi O Tin' }).getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('Remove Kopi O Tin from your cart?')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('status')).toContainText('Removed Kopi O Tin from cart');
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Coupon code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon' }).click();
  await expect(page.getByRole('status')).toContainText('Coupon SAVE10 applied');
  await expect(page.getByRole('term', { name: 'Subtotal' })).toHaveText('RM 11.25');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Change shipping method to Express" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('combobox', { name: 'Shipping method' }).selectOption('Express (RM 18.00)');
  await page.getByRole('button', { name: 'Update shipping' }).click();
  await expect(page.getByRole('status')).toContainText('Shipping updated');
  await expect(page.getByRole('term', { name: 'Shipping' })).toHaveText('RM 18.00');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify subtotal rounding for SAVE10 discount" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('textbox', { name: 'Coupon code' }).fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon' }).click();
  await expect(page.getByRole('status')).toContainText('Coupon SAVE10 applied');
  await expect(page.getByRole('definition', { name: 'Discount' })).toHaveText('RM 1.25');
  await expect(page.getByRole('definition', { name: 'Total' })).toHaveText('RM 19.25');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Validate checkout form with short name error" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Full name').fill('');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('alert')).toContainText('Full name is required');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify order history list and link" } }, async ({ page }) => {
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Order history' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'ORD-1001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ORD-1001' })).toHaveAttribute('href', '/orders/ORD-1001');
  await expect(page.getByRole('link', { name: 'ORD-1001' })).toBeVisible();
});
