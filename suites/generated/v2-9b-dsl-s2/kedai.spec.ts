import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Kedai Kita").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(8);
  await expect(page.getByText("Kopi O Tin").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Teh Tarik Pack").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Matcha Whisk Set").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Pandan Kaya Jar").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Artisan Honey").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Sambal Chili Paste").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Ceramic Mug").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bamboo Cutting Board").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Cart items: 0").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Shop").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Cart").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Orders").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply filters with search and category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "No products found" }).first().getByText("No products found").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Drinks");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add product to cart and redirect" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart", exact: true }).filter({ hasText: "Cart" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "1", exact: true }).filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/cart");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid input" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Cart", exact: true }).filter({ hasText: "Cart updated" }).filter({ visible: true }).first()).toContainText("Cart updated");
  await expect(page.getByRole("textbox", { name: "Full name", exact: true }).filter({ hasText: "Cart items: 2" }).filter({ visible: true }).first()).toContainText("Cart items: 2");
  await expect(page.getByRole("cell").filter({ hasText: "Quantity for Kopi O Tin 2 Update" }).first().getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true })).toHaveValue("2");
  await expect(page.getByRole("cell", { name: "2", exact: true })).toHaveValue("RM 25.00");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item and confirm in modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm remove" }).first().getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm remove" }).first().getByText("Remove Kopi O Tin from your cart?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm remove" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm remove" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Quantity for Kopi O Tin 1 Update" }).first().getByRole("cell", { name: "1", exact: true })).toHaveValue("1");
  await expect(page.getByRole("cell").filter({ hasText: "Line total" }).first().getByRole("cell", { name: "RM 12.50", exact: true })).toHaveValue("RM 12.50");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("Sample entry text");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByText("Invalid coupon code").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply coupon", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Coupon code", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Update shipping to express method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("express");
  await expect(page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("region", { name: "Order summary", exact: true }).filter({ hasText: "RM 18.00" }).filter({ visible: true }).first()).toContainText("RM 18.00");
  await expect(page.getByRole("combobox").filter({ hasText: "Express (RM 18.00)" }).first().getByRole("combobox", { name: "Shipping method", exact: true })).toBeChecked({ checked: true });
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form with short name" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Full name is required" }).first().getByText("Full name is required").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region").filter({ hasText: "Order summary" }).first().getByRole("region", { name: "Checkout", exact: true })).toHaveValue("RM 20.50");
});

test("T09 [R11]", { annotation: { type: 'title', description: "View order history list" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole("heading").filter({ hasText: "Order history" }).first().getByRole("heading", { name: "Order history", exact: true }).filter({ hasText: "Order history" }).filter({ visible: true }).first()).toContainText("Order history");
  await expect(page.getByRole("row").filter({ hasText: "ORD-1001 2026-11-20 Nadia Rahman 3 RM 57.00" }).first().getByRole("cell", { name: "ORD-1001", exact: true }).filter({ hasText: "ORD-1001" }).filter({ visible: true }).first()).toContainText("ORD-1001");
  await expect(page.getByRole("row").filter({ hasText: "ORD-1001 2026-11-20 Nadia Rahman 3 RM 57.00" }).first().getByRole("cell", { name: "Nadia Rahman", exact: true }).filter({ hasText: "Nadia Rahman" }).filter({ visible: true }).first()).toContainText("Nadia Rahman");
  await expect(page.getByRole("row").filter({ hasText: "ORD-1001 2026-11-20 Nadia Rahman 3 RM 57.00" }).first().getByRole("cell", { name: "RM 57.00", exact: true }).filter({ hasText: "RM 57.00" }).filter({ visible: true }).first()).toContainText("RM 57.00");
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to unknown order 404" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByText("Order not found").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Order history", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
