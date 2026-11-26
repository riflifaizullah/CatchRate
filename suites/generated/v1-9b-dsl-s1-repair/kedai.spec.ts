import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify product catalog listing" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading").filter({ hasText: "Shop" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "Shop" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "Cart" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "Orders" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Cart items: 0" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P01" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P02" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P03" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P04" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P05" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P06" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P07" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "P08" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify search and category filter logic" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Drinks");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("row")).toHaveCount(4);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Add item to cart and verify redirection" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Kopi O Tin" }).first().getByRole("button", { name: "Add to cart", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/cart");
  await expect(page.getByRole("status").filter({ hasText: "Added Kopi O Tin to cart" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Quantity for Kopi O Tin", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Update cart quantity with valid input" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("cell").filter({ hasText: "Quantity for Kopi O Tin" }).first().getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).click();
  await page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true }).fill("5");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("Cart updated").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity for Kopi O Tin", exact: true })).toHaveValue("5");
  await expect(page.getByText("RM 62.50").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Remove item and verify confirmation modal" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply valid coupon SAVE10" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Coupon code", exact: true }).fill("SAVE10");
  await page.getByRole("button", { name: "Apply coupon", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Coupon SAVE10 applied" }).filter({ visible: true }).first()).toContainText("Coupon SAVE10 applied");
  await expect(page.getByText("Applied coupon: SAVE10").filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Update shipping to express method" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("combobox", { name: "Shipping method", exact: true }).selectOption("Express (RM 18.00)");
  await page.getByRole("region").filter({ hasText: "Shipping" }).first().getByRole("button", { name: "Update shipping", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Shipping updated" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Shipping", exact: true }).filter({ hasText: "RM 18.00" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R9]", { annotation: { type: 'title', description: "Validate checkout form name length" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Full name", exact: true }).fill("A");
  await page.getByRole("textbox", { name: "Delivery address", exact: true }).fill("123 Main St");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Full name must be at least 2 characters" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R10]", { annotation: { type: 'title', description: "Place order and verify confirmation page" } }, async ({ page }) => {
  await runSetup(page, "kedai", "withCart");
  await page.getByRole("textbox", { name: "Full name", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Delivery address", exact: true }).fill("14 Jalan Ampang");
  await page.getByRole("button", { name: "Place order", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/orders/ORD-1002");
  await expect(page.getByRole("status").filter({ hasText: "Order placed: ORD-1002" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Order ORD-1002").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2026-11-25").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("John Doe").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("14 Jalan Ampang").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Standard").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("None").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("RM 12.50").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("RM 0.00").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("RM 8.00").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Navigate to non-existent order page" } }, async ({ page }) => {
  await page.goto("/orders/ORD-9999");
  await expect(page.getByText("Order not found").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to shop", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
