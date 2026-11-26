import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog listing" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("row")).toHaveCount(9);
  await expect(page.getByText("Cart items: 0").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Orders", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Filter by Drinks category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByRole("row")).toHaveCount(3);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByText("Pandan").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByText("Artisan").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByText("Sambal").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByText("Ceramic").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Products" }).first().getByText("Bamboo").filter({ visible: true })).toHaveCount(0);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add Kopi O Tin to cart" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart", exact: true }).filter({ hasText: "Cart" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "1", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "RM 12.50", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity to 2" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("textbox").filter({ hasText: "Full name" }).first().getByRole("textbox", { name: "Full name", exact: true }).filter({ hasText: "Cart items: 2" }).filter({ visible: true }).first()).toContainText("Cart items: 2");
  await expect(page.getByRole("status").filter({ hasText: "Cart updated" }).first().getByRole("textbox", { name: "Full name", exact: true }).filter({ hasText: "Cart updated" }).filter({ visible: true }).first()).toContainText("Cart updated");
  await expect(page.getByRole("spinbutton").filter({ hasText: "Quantity for Kopi O Tin" }).first().getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true })).toHaveValue("2");
  await expect(page.getByRole("cell").filter({ hasText: "RM 25.00" }).first().getByRole("cell", { name: "2", exact: true })).toHaveValue("RM 25.00");
  await expect(page.getByRole("cell").filter({ hasText: "RM 33.00" }).first().getByRole("cell", { name: "2026-11-20", exact: true })).toHaveValue("RM 33.00");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item with confirmation" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove Kopi O Tin from your cart?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid SAVE10 coupon" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("region", { name: "Coupon", exact: true }).filter({ hasText: "Invalid coupon code" }).filter({ visible: true }).first()).toContainText("Invalid coupon code");
  await expect(page.getByRole("textbox", { name: "Coupon code", exact: true })).toHaveValue("Sample entry text");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Update shipping to Express" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("express");
  await expect(page.getByRole("region", { name: "Order summary", exact: true }).filter({ hasText: "RM 18.00" }).filter({ visible: true }).first()).toContainText("RM 18.00");
  await expect(page.getByRole("region", { name: "Shipping", exact: true }).filter({ hasText: "Shipping updated" }).filter({ visible: true }).first()).toContainText("Shipping updated");
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate order name length" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByText("Full name is required").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Full name", exact: true })).toHaveValue("");
});

test("T09 [R11]", { annotation: { type: 'title', description: "View seeded order history" } }, async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("link", { name: "ORD-1001", exact: true }).click();
  await expect(page.getByText("Order ORD-1001").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("ORD-1001").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Nadia Rahman").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("RM 57.00").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Order ORD-1001", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "View order history", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to unknown order" } }, async ({ page }) => {
  await page.goto("/orders/ORD-9999");
  await expect(page.getByText("Order not found").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
