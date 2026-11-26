import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog listing" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Cart' })).toHaveAttribute('href', '/cart');
  await expect(page.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
  await expect(page.getByText('Cart items: 0')).toBeVisible();
  await expect(page.getByRole('row', { name: 'P01 Kopi O Tin Drinks RM 12.50 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P02 Teh Tarik Pack Drinks RM 14.25 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P03 Matcha Whisk Set Drinks RM 45.00 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P04 Pandan Kaya Jar Pantry RM 9.75 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P05 Artisan Honey Pantry RM 35.75 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P06 Sambal Chili Paste Pantry RM 11.50 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P07 Ceramic Mug Home RM 24.00 Add to cart' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P08 Bamboo Cutting Board Home RM 55.00 Add to cart' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify search and category filter logic" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Drinks');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('status')).toHaveText('No products found');
  await expect(page.getByRole('rowgroup').locator('table')).toHaveCount(1);
  await expect(page.getByRole('rowgroup').locator('table').locator('tr').filter({ hasText: 'Drinks' })).toHaveCount(3);
  await expect(page.getByRole('rowgroup').locator('table').locator('tr').filter({ hasText: 'Pantry' })).toHaveCount(0);
  await expect(page.getByRole('rowgroup').locator('table').locator('tr').filter({ hasText: 'Home' })).toHaveCount(0);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirection" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).first().click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByRole('status')).toContainText('Added Kopi O Tin to cart');
  await expect(page.getByText('Cart items: 1')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid input" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' }).fill('2');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByRole('status')).toHaveText('Cart updated');
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' })).toHaveValue('2');
  await expect(page.getByText('RM 12.50')).toHaveCount(1);
  await expect(page.getByText('RM 25.00')).toBeVisible();
  await expect(page.getByText('Cart items: 2')).toBeVisible();
  await expect(page.getByText('Subtotal')).toHaveAttribute('data-value', 'RM 25.00');
  await expect(page.getByText('Total')).toHaveAttribute('data-value', 'RM 33.50');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item and verify confirmation modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('Remove Kopi O Tin from your cart?');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Coupon code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon' }).click();
  await expect(page.getByRole('status')).toContainText('Coupon SAVE10 applied');
  await expect(page.getByRole('term', { name: 'Discount' })).toHaveText('RM -1.25');
  await expect(page.getByRole('term', { name: 'Total' })).toHaveText('RM 19.25');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Update shipping to express method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('combobox', { name: 'Shipping method' }).selectOption('Express (RM 18.00)');
  await page.getByRole('button', { name: 'Update shipping' }).click();
  await expect(page.getByRole('status')).toContainText('Shipping updated');
  await expect(page.getByText('Shipping')).toHaveText('RM 18.00');
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form name length" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Full name').fill('a');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('alert')).toContainText('Full name must be at least 2 characters');
});

test("T09 [R10]", { annotation: { type: 'title', description: "Place order and verify confirmation page" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('alert')).toContainText('Order placed: ORD-1002');
  await expect(page).toHaveURL('/orders/ORD-1002');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Order ORD-1002');
  await expect(page.getByRole('term', { name: 'Order number' })).toHaveText('ORD-1002');
  await expect(page.getByRole('term', { name: 'Date' })).toHaveText('2026-11-25');
  await expect(page.getByRole('term', { name: 'Customer' })).toHaveText('Sample entry text');
  await expect(page.getByRole('term', { name: 'Delivery address' })).toHaveText('Sample description text');
  await expect(page.getByRole('term', { name: 'Shipping method' })).toHaveText('Standard');
  await expect(page.getByRole('term', { name: 'Coupon' })).toHaveText('None');
  await expect(page.getByRole('term', { name: 'Subtotal' })).toHaveText('RM 12.50');
  await expect(page.getByRole('term', { name: 'Discount' })).toHaveText('RM 0.00');
  await expect(page.getByRole('term', { name: 'Shipping' })).toHaveText('RM 8.00');
  await expect(page.getByRole('term', { name: 'Total' })).toHaveText('RM 20.50');
  await expect(page.getByRole('row', { name: 'Kopi O Tin' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'View order history' })).toHaveAttribute('href', '/orders');
  await expect(page.getByRole('link', { name: 'Back to shop' })).toHaveAttribute('href', '/');
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to non-existent order page" } }, async ({ page }) => {
  await page.goto('/orders/ORD-9999');
  await expect(page.getByRole('heading')).toHaveText('Order not found');
  await expect(page.getByRole('link', { name: 'Back to shop' })).toBeVisible();
});
