import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought Whole Milk Dairy Decrease quantity for Whole Milk 2 Increase quantity for Whole Milk Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Sourdough Bread as bought Sourdough Bread Bakery Decrease quantity for Sourdough Bread 1 Increase quantity for Sourdough Bread Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought Bananas Produce Decrease quantity for Bananas 6 Increase quantity for Bananas Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Dish Soap as bought Dish Soap Household Decrease quantity for Dish Soap 1 Increase quantity for Dish Soap Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Sort by", exact: true }).filter({ hasText: "Added order" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R3]", { annotation: { type: 'title', description: "Test empty name validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("   ");
  await page.getByRole("button", { name: "Add item", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Test duplicate item validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Whole Milk");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item already exists" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle item bought state" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought Whole Milk Dairy Decrease quantity for Whole Milk 2 Increase quantity for Whole Milk Delete" }).first().getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining (3 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (3 units)");
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter items by status" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "All" }).first().getByRole("button", { name: "To buy", exact: true }).click();
  await expect(page.getByRole("button", { name: "To buy", exact: true }).filter({ hasText: "To buy" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Filter and sort" }).first().getByRole("combobox", { name: "Sort by", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("Name (A-Z)");
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought Bananas Produce" }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items with modal" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove all bought items?").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("3 items remaining (4 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "View summary page data" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("heading").filter({ hasText: "Category Summary" }).filter({ visible: true }).first()).toContainText("Category Summary");
});
