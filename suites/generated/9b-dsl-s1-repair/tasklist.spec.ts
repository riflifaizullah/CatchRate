import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify seeded list and initial counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toContainText("Whole Milk");
  await expect(page.getByRole("cell").filter({ hasText: "Sourdough Bread" }).filter({ visible: true }).first()).toContainText("Sourdough Bread");
  await expect(page.getByRole("cell").filter({ hasText: "Bananas" }).filter({ visible: true }).first()).toContainText("Bananas");
  await expect(page.getByRole("cell").filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toContainText("Dish Soap");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Add new item and verify persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("   Test Item   ");
  await page.getByRole("combobox", { name: "Category", exact: true }).selectOption("Produce");
  await page.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("1");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Test Item" }).first().getByRole("cell").filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
  await expect(page.getByRole("textbox", { name: "Item name", exact: true }).filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("status").filter({ hasText: "4 items remaining (6 units)" }).filter({ visible: true }).first()).toContainText("4 items remaining (6 units)");
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Test Item" }).first().getByRole("cell").filter({ hasText: "Test Item" }).filter({ visible: true }).first()).toContainText("Test Item");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Validate empty item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByText("Item name is required").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R3]", { annotation: { type: 'title', description: "Validate duplicate item name error" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("Test Item");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page.getByRole("textbox", { name: "Item name", exact: true }).fill("test item");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Item already exists" }).filter({ visible: true }).first()).toContainText("Item already exists");
});

test("T05 [R4]", { annotation: { type: 'title', description: "Toggle bought state and update counter" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: false });
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (4 units)");
  await page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Mark Bananas as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("status").filter({ hasText: "2 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("2 items remaining (4 units)");
  await page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (4 units)" }).filter({ visible: true }).first()).toContainText("1 item remaining (4 units)");
  await page.getByRole("checkbox", { name: "Mark Whole Milk as bought", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 item remaining (4 units)" }).filter({ visible: true }).first()).toContainText("1 item remaining (4 units)");
});

test("T06 [R5]", { annotation: { type: 'title', description: "Decrease quantity and verify bounds" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("spinbutton", { name: "Decrease quantity for Whole Milk", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Decrease quantity for Whole Milk", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "Quantity", exact: true })).toHaveValue("1");
  await expect(page.getByRole("button", { name: "Decrease quantity for Whole Milk", exact: true }).filter({ hasText: "-" }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("button").filter({ hasText: "Decrease quantity for" })).toHaveCount(0);
  await expect(page.getByText("2 items remaining (3 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R6]", { annotation: { type: 'title', description: "Apply category filter and verify results" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Category filter", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Category filter", exact: true }).selectOption("Dairy");
  await expect(page.getByRole("row").filter({ hasText: "Whole Milk" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Dish Soap" }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "Bananas" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "Sourdough Bread" }).filter({ visible: true })).toHaveCount(0);
});

test("T08 [R7]", { annotation: { type: 'title', description: "Sort by name and verify order" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Sort by", exact: true }).filter({ visible: true }).first()).toBeVisible();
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

test("T09 [R8]", { annotation: { type: 'title', description: "Delete item with confirmation modal" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Remove \"Whole Milk\" from your shopping list?").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("dialog").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText("2 items remaining (3 units)").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Navigate to summary page" } }, async ({ page }) => {
  await page.goto("/summary");
  await expect(page.getByText("Category Summary").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 items remaining (4 units)" }).filter({ visible: true }).first()).toContainText("3 items remaining (4 units)");
  await expect(page.getByRole("row").filter({ hasText: "Produce" }).filter({ visible: true }).first()).toContainText("Produce");
  await expect(page.getByRole("row").filter({ hasText: "Dairy" }).filter({ visible: true }).first()).toContainText("Dairy");
  await expect(page.getByRole("row").filter({ hasText: "Bakery" }).filter({ visible: true }).first()).toContainText("Bakery");
  await expect(page.getByRole("row").filter({ hasText: "Household" }).filter({ visible: true }).first()).toContainText("Household");
});
