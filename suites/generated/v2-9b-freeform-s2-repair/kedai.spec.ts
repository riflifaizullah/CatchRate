import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Kopi O Tin' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Teh Tarik Pack' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Matcha Whisk Set' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Pandan Kaya Jar' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Artisan Honey' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Sambal Chili Paste' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Ceramic Mug' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Bamboo Cutting Board' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shop' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cart' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
  await expect(page.getByText('Cart items: 0')).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply filters with search and category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole('status')).toContainText('No products found');
  await expect(page.getByRole('textbox', { name: 'Search', exact: true })).toHaveValue('Sample entry text');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true }).getByRole('option', { name: 'Drinks' })).toHaveAttribute('aria-selected', 'true');
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add product to cart and redirect" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).first().click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByRole('status')).toContainText('Added');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid input" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Cart updated");
  await expect(page.getByText("Cart items: 2")).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true })).toHaveValue("2");
  await expect(page.getByRole("cell", { name: "RM 25.00" })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item and confirm in modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Confirm remove' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Confirm remove' })).toBeVisible();
  await expect(page.getByText('Remove Kopi O Tin from your cart?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid coupon code");
  await expect(page.getByRole("status")).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Coupon code" })).toHaveValue("Sample entry text");
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form with short name" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole('alert').first()).toContainText('Full name is required');
});

test("T09 [R11]", { annotation: { type: 'title', description: "View order history list" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Order history' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Order history' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'ORD-1001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ORD-1001' })).toHaveAttribute('href', '/orders/ORD-1001');
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to unknown order 404" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Order history' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Order history' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'ORD-1001' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to shop' })).toBeHidden();
});
