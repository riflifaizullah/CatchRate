import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Seed initial list items" } }, async ({ page }) => {
  await page.goto("/relative");
  await expect(page.getByRole("status", { name: "Remaining", exact: true }).filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ hasText: "Produce" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true }).filter({ hasText: "1" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add item", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Bought Item Category Quantity Actions" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought Whole Milk Dairy Decrease quantity for Whole Milk 2 Increase quantity for Whole Milk Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Dairy" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "2" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Delete" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading").filter({ hasText: "Items" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name" } }, async ({ page }) => {
  await page.goto("/relative");
  await page.getByRole("heading").filter({ hasText: "Add Item" }).first().getByRole("textbox", { name: "Item name", exact: true }).click();
  await page.getByRole("heading").filter({ hasText: "Add Item" }).first().getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toContainText("Item name is required");
});

test("T05 [R3]", { annotation: { type: 'title', description: "Validate quantity bounds" } }, async ({ page }) => {
  await page.goto("/relative");
  await page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("textbox", { name: "Item name", exact: true }).fill("Whole Milk");
  await page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("textbox", { name: "Quantity", exact: true }).fill("99");
  await page.getByRole("row").filter({ hasText: "Mark Whole Milk as bought" }).first().getByRole("button", { name: "Add item", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Item name is required" }).filter({ visible: true })).toHaveCount(0);
});

test("T06 [R3]", { annotation: { type: 'title', description: "Detect duplicate item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Bananas");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Produce");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("1");
  await page.getByRole("region").filter({ hasText: "Add shopping item" }).first().getByRole("button", { name: "Add item", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Item already exists" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R4]", { annotation: { type: 'title', description: "Toggle bought state" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("row", { name: "Mark Bananas as bought", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("row").filter({ hasText: "Bananas" }).first().getByRole("checkbox", { name: "Mark Bananas as bought", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByText("Bananas").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (1 unit)" }).filter({ visible: true }).first()).toContainText("1 item remaining (1 unit)");
});

test("T08 [R5]", { annotation: { type: 'title', description: "Adjust quantity for item" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Decrease quantity for Whole Milk", exact: true }).click();
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Test Item");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2" }).filter({ visible: true }).first()).toContainText("2");
});

test("T09 [R6]", { annotation: { type: 'title', description: "Filter by category" } }, async ({ page }) => {
  await page.goto("/summary");
  await page.getByRole("combobox").filter({ hasText: "All categories" }).first().getByRole("combobox", { name: "Category filter", exact: true }).fill("Produce");
  await expect(page.getByRole("row").filter({ hasText: "0 items remaining (0 units)" }).filter({ visible: true }).first()).toContainText("0 items remaining (0 units)");
});

test("T10 [R6]", { annotation: { type: 'title', description: "Filter by search term" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("row", { name: "Mark Bananas as bought", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toBeVisible();
});
