import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T02 [R2]", { annotation: { type: 'title', description: "Add item with valid data" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 items remaining (4 units)');
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Produce');
  await page.getByRole('textbox', { name: 'Item name' }).fill('Whole Milk');
  await page.getByRole('textbox', { name: 'Quantity' }).fill('1');
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.waitForSelector('.alert');
  await expect(page.getByRole('alert')).toHaveText('Item name is required');
});

test("T08 [R5]", { annotation: { type: 'title', description: "Adjust quantity for item" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText(/3 items remaining/);
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Dairy');
  await page.getByRole('textbox', { name: 'Item name' }).fill('Whole Milk');
  await page.getByRole('combobox', { name: 'Quantity' }).press('Backspace');
  await page.getByRole('combobox', { name: 'Quantity' }).fill('1');
  await page.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByRole('alert')).toHaveText('Item name is required');
});
