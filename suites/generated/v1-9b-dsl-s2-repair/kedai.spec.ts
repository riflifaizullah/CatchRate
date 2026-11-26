import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog and navigation" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Orders", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Kopi O Tin").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Teh Tarik Pack").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Matcha Whisk Set").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Pandan Kaya Jar").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Artisan Honey").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Sambal Chili Paste").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Ceramic Mug").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bamboo Cutting Board").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Cart items: 0").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Shop").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify search and category filter application" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "No products found" }).filter({ visible: true }).first()).toContainText("No products found");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirect" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/cart");
  await expect(page.getByText("Added Kopi O Tin to cart").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid integer" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("5");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Cart updated" }).filter({ visible: true }).first()).toContainText("Cart updated");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove cart item via confirmation modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ hasText: "Remove Kopi O Tin from your cart?" }).filter({ visible: true }).first()).toContainText("Remove Kopi O Tin from your cart?");
  await page.getByRole("dialog").filter({ hasText: "Confirm remove" }).first().getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/cart");
  await expect(page.getByRole("status").filter({ hasText: "Removed Kopi O Tin from cart" }).filter({ visible: true }).first()).toContainText("Removed Kopi O Tin from cart");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("SAVE10");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Coupon SAVE10 applied" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Change shipping method to Express" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true }).click();
  await expect(page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true })).toHaveValue("Express (RM 18.00)");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("button", { name: "Update shipping", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping updated" }).filter({ visible: true }).first()).toContainText("Shipping updated");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify subtotal rounding for SAVE10 discount" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("cell").filter({ hasText: "RM 25.00" }).filter({ visible: true }).first()).toContainText("RM 25.00");
  await page.getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("Store pickup (RM 0.00)");
  await page.getByRole("button", { name: "Update shipping", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Shipping", exact: true }).filter({ hasText: "RM 0.00" }).filter({ visible: true }).first()).toContainText("RM 0.00");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("SAVE10");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Coupon SAVE10 applied" }).filter({ visible: true }).first()).toContainText("Coupon SAVE10 applied");
  await expect(page.getByRole("cell", { name: "Discount", exact: true })).toHaveValue("-RM 2.53");
});

test("T09 [R9]", { annotation: { type: 'title', description: "Validate checkout form with short name error" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Full name", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Delivery address", exact: true }).fill("123 Main St");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Full name is required" }).filter({ visible: true }).first()).toContainText("Full name is required");
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify order history list and link" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole("heading").filter({ hasText: "Order history" }).filter({ visible: true }).first()).toContainText("Order history");
  await expect(page.getByText("ORD-1001").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "ORD-1001", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
