import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and initial counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(5);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Eggs");
  await page.getByRole("combobox").filter({ hasText: "Category filter" }).first().getByRole("combobox", { name: "Category", exact: true }).click();
  await page.getByRole("combobox").filter({ hasText: "Category filter" }).first().getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Mark Eggs as bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name input" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByText("Item name is required").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle item bought state and counter" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 units" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Apply category filter to list" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "All categories" }).first().getByRole("combobox", { name: "Category filter", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort items by name alphabetically" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Sort by", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("Name (A-Z)");
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Bananas", "Dish Soap", "Sourdough Bread", "Whole Milk"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete single item with confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Mark Sourdough Bread as bought" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove \"Sourdough Bread\" from your shopping list?").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByText("Sourdough Bread").filter({ visible: true })).toHaveCount(0);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear all bought items" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Clear bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm clear bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("table", { name: "Category summary", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Produce").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dairy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bakery").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Household").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("To buy").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Bought").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remaining units").filter({ visible: true }).first()).toBeVisible();
});
