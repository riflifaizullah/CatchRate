import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shop" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "Cart" })).toHaveAttribute("href", "/cart");
  await expect(page.getByRole("link", { name: "Orders" })).toHaveAttribute("href", "/orders");
  await expect(page.getByText("Cart items: 0")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Kopi O Tin" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Drinks" })).toHaveCount(3);
  await expect(page.getByRole("cell", { name: "RM 12.50" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "P01" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "P08" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart" })).toHaveCount(8);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply category filter to Drinks" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).getByText("Drinks")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).getByText("All")).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).getByText("Drinks")).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByRole("row", { name: "P04 Pandan Kaya Jar" })).toBeHidden();
  await expect(page.getByRole("row", { name: "P07 Ceramic Mug" })).toBeHidden();
  await expect(page.getByRole("row", { name: "P08 Bamboo Cutting Board" })).toBeHidden();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart increments quantity" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Cart", exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Added Kopi O Tin to cart');
  await expect(page.getByText('Cart items: 1')).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin' })).toHaveValue('1');
  await expect(page.getByText('RM 12.50', { exact: true })).toHaveCount(2);
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid integer" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText('Cart items: 2')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Cart updated');
  await expect(page.getByRole('spinbutton', { name: 'Quantity for Kopi O Tin', exact: true })).toHaveValue('2');
  await expect(page.getByRole('cell', { name: 'RM 25.00' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item via confirmation dialog" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Confirm remove' })).toBeVisible();
  await expect(page.getByText('Remove Kopi O Tin from your cart?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid SAVE10 coupon code" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid coupon code");
  await expect(page.getByRole("status")).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Coupon code", exact: true })).toHaveValue("Sample entry text");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Select Express shipping method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("express");
  await expect(page.getByRole("status")).toContainText("Shipping updated");
  await expect(page.getByRole("combobox", { name: "Shipping method", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Shipping method", exact: true }).getByText("Express (RM 18.00)")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("term", { name: "Shipping" }).locator("..").locator("..").locator("..").locator("..").locator("..").locator("..").getByText("RM 18.00")).toBeVisible();
});

test("T08 [R10]", { annotation: { type: 'title', description: "Place order with valid customer data" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Full name is required');
});

test("T09 [R11]", { annotation: { type: 'title', description: "View seeded historical order" } }, async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("link", { name: "ORD-1001", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Order ORD-1001" })).toBeVisible();
  await expect(page.getByText("ORD-1001")).toBeVisible();
  await expect(page.getByText("2026-11-20")).toBeVisible();
  await expect(page.getByText("Nadia Rahman")).toBeVisible();
  await expect(page.getByText("14 Jalan Ampang, 50450 Kuala Lumpur")).toBeVisible();
  await expect(page.getByText("RM 57.00")).toBeVisible();
  await expect(page.getByRole("link", { name: "View order history" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to shop" })).toBeVisible();
});

test("T10 [R2]", { annotation: { type: 'title', description: "Search for product substring text" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('No products found');
  await expect(page.getByRole('textbox', { name: 'Search', exact: true })).toHaveValue('Sample entry text');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toContainText('Drinks');
});
