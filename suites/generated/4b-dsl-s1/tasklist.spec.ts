import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("row").filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await expect(page.getByRole("row").filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("row").filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
  await expect(page.getByRole("combobox", { name: "Sort by", exact: true }).filter({ hasText: "Added order" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Garlic Butter");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Produce");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).press("Enter");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Garlic Butter added" }).filter({ visible: true }).first()).toContainText("Garlic Butter added");
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Garlic Butter" }).filter({ visible: true }).first()).toContainText("Garlic Butter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Garlic Butter" }).filter({ visible: true })).toHaveCount(0);
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter items by category" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "Category filter" }).first().getByRole("button", { name: "Produce", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (2 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Shopping list items" }).first().getByRole("row")).toHaveCount(1);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "Sort by" }).first().getByRole("button", { name: "Name (A-Z)", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 items remaining (1 unit)" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation dialog" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("cell").filter({ hasText: "Delete" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items modal" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Items" }).first().getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm clear bought", exact: true }).filter({ hasText: "Remove all bought items?" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
});
