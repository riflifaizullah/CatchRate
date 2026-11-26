import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("row").filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await expect(page.getByRole("row").filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("row").filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
  await expect(page.getByRole("combobox", { name: "Sort by", exact: true })).toHaveValue("Added order");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true })).toBeChecked({ checked: false });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Sourdough Bread as bought", exact: true })).toBeChecked({ checked: false });
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Dish Soap as bought", exact: true })).toBeChecked({ checked: false });
});

test("T02 [R3]", { annotation: { type: 'title', description: "Test add item validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Add shopping item" }).first().getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Test duplicate item detection" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Whole Milk");
  await page.getByRole("combobox", { name: "Category", exact: true }).fill("Dairy");
  await page.getByRole("button", { name: "Add item", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Item already exists" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Verify toggle bought state" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (1 unit)" }).filter({ visible: true }).first()).toContainText("1 item remaining (1 unit)");
  await expect(page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Sourdough Bread as bought", exact: true })).toBeChecked({ checked: false });
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Dish Soap as bought", exact: true })).toBeChecked({ checked: false });
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify category filter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "Category filter" }).first().getByRole("button", { name: "Produce", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).first().getByRole("status").filter({ hasText: "1 item remaining (1 unit)" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Verify sort by name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Filter and sort" }).first().getByRole("combobox", { name: "Sort by", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("Name (A-Z)");
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Mark Bananas as bought..." }).first().getByText("Bananas").filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify delete confirmation modal" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("cell").filter({ hasText: "Delete" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Verify clear bought modal" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "Clear bought" }).first().getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm clear bought" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify summary page display" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading").filter({ hasText: "Category Summary" }).filter({ visible: true }).first()).toContainText("Category Summary");
  await expect(page.getByRole("row").filter({ hasText: "Category To buy Bought Remaining units" }).filter({ visible: true }).first()).toContainText("Category To buy Bought Remaining units");
  await expect(page.getByRole("row").filter({ hasText: "Produce 0 1 0" }).first().getByRole("cell")).toHaveCount(4);
});
