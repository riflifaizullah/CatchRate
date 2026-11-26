import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded items and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("cell", { name: "Mark Whole Milk as bought", exact: true }).filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("cell", { name: "Mark Sourdough Bread as bought", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await expect(page.getByRole("cell", { name: "Mark Bananas as bought", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("cell", { name: "Mark Dish Soap as bought", exact: true }).filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add valid item and persist" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Eggs");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Dairy");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("2");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Item name", exact: true })).toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByText("Eggs").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item name is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Toggle bought state and counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining (3 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (3 units)");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Increase quantity and disable button" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("3");
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("99");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).first().getByRole("button", { name: "Increase quantity for Whole Milk", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("T06 [R6]", { annotation: { type: 'title', description: "Filter by category" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("cell", { name: "Produce", exact: true }).filter({ hasText: "Produce" }).filter({ visible: true }).first()).toContainText("Produce");
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ hasText: "Dairy" }).filter({ visible: true }).first()).toContainText("Dairy");
  await page.getByRole("combobox", { name: "Category", exact: true }).fill("Dairy");
  await expect(page.getByRole("combobox", { name: "Category", exact: true }).filter({ hasText: "Dairy" }).filter({ visible: true }).first()).toContainText("Dairy");
  await expect(page.getByRole("cell", { name: "Whole Milk", exact: true }).filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Bananas", exact: true }).filter({ hasText: "Bananas" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Dish Soap", exact: true }).filter({ hasText: "Dish Soap" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("cell", { name: "Sourdough Bread", exact: true }).filter({ hasText: "Sourdough Bread" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Sort by name" } }, async ({ page }) => {
  await page.goto("/");
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Bananas", "Dish Soap", "Whole Milk", "Sourdough Bread"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
  await page.getByRole("combobox").filter({ hasText: "Sort by" }).first().getByRole("combobox", { name: "Sort by", exact: true }).selectOption("Name (A-Z)");
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Dish Soap", "Whole Milk", "Sourdough Bread", "Bananas"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T08 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("cell").filter({ hasText: "Delete" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove \"Whole Milk\" from your shopping list?").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining (3 units)" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Clear bought items" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Clear bought", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Clear bought", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Remove all bought items?" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("dialog").filter({ hasText: "Remove all bought items?" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByText("Bananas").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText("2 items remaining").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
});
