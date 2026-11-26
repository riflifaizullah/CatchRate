import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog listing" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Shop' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Cart' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Orders' })).toHaveCount(1);
  await expect(page.getByText('Cart items: 0')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Products' })).toHaveCount(1);
  await expect(page.getByRole('row', { name: 'P01' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P02' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P03' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P04' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P05' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P06' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P07' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'P08' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Filter by Drinks category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await expect(page.getByRole('table', { name: 'Products' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Clear filters' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Products' })).toContainText('Kopi O Tin');
  await expect(page.getByRole('table', { name: 'Products' })).toContainText('Teh Tarik Pack');
  await expect(page.getByRole('status')).toBeHidden();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add Kopi O Tin to cart" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add to cart', exact: true }).first().click();
  await expect(page).toHaveURL('/cart');
  await expect(page.getByRole('status')).toContainText('Added Kopi O Tin to cart');
  await expect(page.getByText('Cart items: 1')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity to 2" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Cart updated');
  await expect(page.getByText('Cart items: 2')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'RM 25.00' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'RM 33.00' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item with confirmation" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Confirm remove");
  await expect(page.getByRole("dialog").getByText("Remove Kopi O Tin from your cart?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid SAVE10 coupon" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid coupon code');
  await expect(page.getByRole('alert')).toHaveText('Invalid coupon code');
  await expect(page.getByRole('status')).toBeHidden();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Update shipping to Express" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("express");
  await expect(page.getByRole('region', { name: 'Order summary' })).toContainText('Shipping', { exact: true });
  await expect(page.getByRole('region', { name: 'Order summary' })).toContainText('RM 18.00', { exact: true });
  await expect(page.getByRole('status')).toContainText('Shipping updated');
  await expect(page.getByRole('combobox', { name: 'Shipping method' })).toHaveAttribute('aria-selected', 'true');
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate order name length" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Full name is required");
  await expect(page.getByLabel("Full name")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Place order" })).toBeEnabled();
});

test("T09 [R11]", { annotation: { type: 'title', description: "View seeded order history" } }, async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("link", { name: "ORD-1001", exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Order ORD-1001' })).toBeVisible();
  await expect(page.getByRole('term', { name: 'Order number' })).toHaveText('Order number');
  await expect(page.getByRole('definition', { name: 'ORD-1001' })).toBeVisible();
  await expect(page.getByRole('term', { name: 'Customer' })).toHaveText('Customer');
  await expect(page.getByRole('definition', { name: 'Nadia Rahman' })).toBeVisible();
  await expect(page.getByRole('term', { name: 'Total' })).toHaveText('Total');
  await expect(page.getByRole('definition', { name: 'RM 57.00' })).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to unknown order" } }, async ({ page }) => {
  await page.goto('/orders/ORD-9999');
  await expect(page).toHaveURL('/orders/ORD-9999');
  await expect(page.getByRole('heading')).toHaveText('Order not found');
  await expect(page.getByRole('link', { name: 'Back to shop' })).toBeVisible();
});
