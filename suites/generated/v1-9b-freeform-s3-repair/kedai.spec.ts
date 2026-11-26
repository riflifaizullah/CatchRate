import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Cart' })).toHaveAttribute('href', '/cart');
  await expect(page.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders');
  await expect(page.getByText('Cart items: 0')).toBeVisible();
  await expect(page.getByRole('row', { name: 'P01 Kopi O Tin Drinks RM 12.50' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P02 Teh Tarik Pack Drinks RM 14.25' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P03 Matcha Whisk Set Drinks RM 45.00' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P04 Pandan Kaya Jar Pantry RM 9.75' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P05 Artisan Honey Pantry RM 35.75' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P06 Sambal Chili Paste Pantry RM 11.50' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P07 Ceramic Mug Home RM 24.00' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P08 Bamboo Cutting Board Home RM 55.00' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply category filter for drinks" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Drinks');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('status')).toContainText('Drinks');
  await expect(page.getByRole('row').filter({ hasText: 'Drinks' })).toHaveCount(3);
  await expect(page.getByRole('row').filter({ hasText: 'Pantry' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Home' })).toHaveCount(0);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirect" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByRole('status')).toContainText('Added');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity and recalculate totals" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' }).fill('2');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByRole('status')).toContainText('Cart updated');
  await expect(page.getByRole('cell', { name: 'Kopi O Tin' })).toContainText('RM 25.00');
  await expect(page.getByText('Cart items:')).toHaveText('Cart items: 2');
  await expect(page.getByRole('term', { name: 'Subtotal' })).toHaveText('RM 25.00');
  await expect(page.getByRole('term', { name: 'Total' })).toHaveText('RM 33.00');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item with confirmation dialog" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('row', { name: 'Kopi O Tin' }).getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('Remove Kopi O Tin from your cart?')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Removed Kopi O Tin from cart')).toBeVisible();
  await expect(page.getByText('Cart items: 0')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Your cart is empty');
  await expect(page.getByRole('region', { name: 'Coupon' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Shipping' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Order summary' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Checkout' })).toBeHidden();
  await expect(page.getByRole('combobox')).toHaveValue('Standard (RM 8.00)');
  await expect(page.getByRole('textbox', { name: 'Coupon code' })).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Full name' })).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Delivery address' })).toBeDisabled();
  await expect(page.getByRole('combobox')).toHaveValue('Standard (RM 8.00)');
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Coupon code').fill('SAVE10');
  await page.getByRole('button', { name: 'Apply coupon' }).click();
  await expect(page.getByRole('status')).toContainText('Coupon SAVE10 applied');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Select Express shipping method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('combobox', { name: 'Shipping method' }).selectOption('Express (RM 18.00)');
  await page.getByRole('button', { name: 'Update shipping' }).click();
  await expect(page.getByRole('status')).toContainText('Shipping updated');
  await expect(page.getByRole('status')).toHaveText('Shipping updated');
  await expect(page.getByRole('term', { name: 'Shipping' })).toHaveAttribute('aria-describedby', 'shipping-cost');
  await expect(page.getByRole('definition', { name: 'Shipping' })).toHaveText('RM 18.00');
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form empty name" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByLabel('Full name').fill('');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('alert')).toContainText('Full name is required');
});

test("T09 [R10]", { annotation: { type: 'title', description: "Place order and verify order history" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\/ORD-1002/);
  await expect(page.getByRole('heading', { name: 'Order ORD-1002' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Order placed: ORD-1002');
  await expect(page.getByText('Order number')).toHaveAttribute('aria-label', 'Order number');
  await expect(page.getByText('ORD-1002')).toBeVisible();
  await expect(page.getByText('Kopi O Tin')).toBeVisible();
  await expect(page.getByText('RM 12.50')).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "View order history page" } }, async ({ page }) => {
  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Order history' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ORD-1001' })).toBeVisible();
  await expect(page.getByText('Nadia Rahman')).toBeVisible();
  await expect(page.getByText('RM 57.00')).toBeVisible();
});
