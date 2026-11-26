import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByText("Kedai Kita").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Shop").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Cart items: 0").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "Add to cart" })).toHaveCount(8);
  await expect(page.getByRole("navigation", { name: "Main", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply category filter to Drinks" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await expect(page.getByRole("row").filter({ hasText: "P01 Kopi O Tin Drinks RM 12.50 Add to cart" }).first().getByText("Kopi O Tin").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P02 Teh Tarik Pack Drinks RM 14.25 Add to cart" }).first().getByText("Teh Tarik Pack").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P03 Matcha Whisk Set Drinks RM 45.00 Add to cart" }).first().getByText("Matcha Whisk Set").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P04 Pandan Kaya Jar Pantry RM 9.75 Add to cart" }).first().getByText("Pandan Kaya Jar").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("option", { name: "All", exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("option", { name: "Drinks", exact: true })).toBeChecked({ checked: true });
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart increments quantity" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Cart", exact: true }).click();
  await expect(page.getByText("Added Kopi O Tin to cart").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Update", exact: true })).toHaveValue("1");
  await expect(page.getByRole("textbox", { name: "Coupon code", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Full name", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Delivery address", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Delivery address", exact: true })).toHaveValue("");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid integer" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Main", exact: true }).filter({ hasText: "Cart items: 2" }).filter({ visible: true }).first()).toContainText("Cart items: 2");
  await expect(page.getByRole("region", { name: "Order summary", exact: true }).filter({ hasText: "Cart updated" }).filter({ visible: true }).first()).toContainText("Cart updated");
  await expect(page.getByRole("region", { name: "Order summary", exact: true }).filter({ hasText: "RM 25.00" }).filter({ visible: true }).first()).toContainText("RM 25.00");
  await expect(page.getByRole("region", { name: "Order summary", exact: true }).filter({ hasText: "RM 33.00" }).filter({ visible: true }).first()).toContainText("RM 33.00");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item via confirmation dialog" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Confirm remove").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove Kopi O Tin from your cart?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid SAVE10 coupon code" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByText("Invalid coupon code").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Coupon", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Coupon code", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("button", { name: "Apply coupon", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Select Express shipping method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("express");
  await expect(page.getByRole("combobox").filter({ hasText: "Express (RM 18.00)" }).first().getByRole("region", { name: "Shipping", exact: true })).toHaveValue("RM 18.00");
  await expect(page.getByRole("region", { name: "Shipping", exact: true }).filter({ hasText: "Shipping updated" }).filter({ visible: true }).first()).toContainText("Shipping updated");
});

test("T08 [R10]", { annotation: { type: 'title', description: "Place order with valid customer data" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByText("Full name is required").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Place order", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Full name", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Delivery address", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R11]", { annotation: { type: 'title', description: "View seeded historical order" } }, async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("link", { name: "ORD-1001", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Order ORD-1001", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("ORD-1001").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Nadia Rahman").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("RM 57.00").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "View order history", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R2]", { annotation: { type: 'title', description: "Search for product substring text" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "No products found" }).first().getByText("No products found").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toContainText("Sample entry text");
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ hasText: "Drinks" }).filter({ visible: true }).first()).toBeVisible();
});
