import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog display" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading").filter({ hasText: "Shop" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Orders", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply filters", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Clear filters", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "P01" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Kopi O Tin" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Drinks" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "RM 12.50" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "P02" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Apply category filter for drinks" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Kopi O Tin", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Teh Tarik Pack", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Matcha Whisk Set", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Ceramic Mug", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Pandan Kaya Jar", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Bamboo Cutting Board", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirect" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "P01" }).first().getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/cart");
  await expect(page.getByRole("status").filter({ hasText: "Added Kopi O Tin to cart" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity and recalculate totals" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("cell").filter({ hasText: "Kopi O Tin" }).first().getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("3");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("Cart updated").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true })).toHaveValue("3");
  await expect(page.getByText("RM 37.50").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item with confirmation dialog" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm remove", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove Kopi O Tin from your cart?").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("Removed Kopi O Tin from cart").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "Kopi O Tin" })).toHaveCount(0);
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("SAVE10");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Coupon SAVE10 applied" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Select Express shipping method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true }).click();
  await expect(page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true })).toHaveValue("Express (RM 18.00)");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("button", { name: "Update shipping", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping updated" }).filter({ visible: true }).first()).toContainText("Shipping updated");
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form empty name" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Full name", exact: true }).fill("");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Full name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R10]", { annotation: { type: 'title', description: "Place order and verify order history" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Full name", exact: true }).fill("John");
  await page.getByRole("textbox", { name: "Delivery address", exact: true }).fill("123 Main St");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/orders/ORD-1002");
  await expect(page.getByText("Order placed: ORD-1002").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "View order history page" } }, async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByRole("heading").filter({ hasText: "Order history" }).filter({ visible: true }).first()).toContainText("Order history");
});
