import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T06 [R5]", { annotation: { type: 'title', description: "Adjust quantity within bounds" } }, async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('text: "Decrease quantity for Whole Milk"');
  await page.getByRole('button', { name: 'Decrease quantity for Whole Milk' }).click();
  await page.waitForSelector('text: "1"');
  await page.getByRole('button', { name: 'Increase quantity for Whole Milk' }).click();
  await page.waitForSelector('text: "1"');
  await expect(page.getByText('No matching items')).toBeVisible();
});

test("T08 [R6]", { annotation: { type: 'title', description: "Search case-insensitive items" } }, async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('text: Sourdough Bread', { exact: true });
  const searchText = page.getByRole('textbox', { name: 'Search items' });
  const expectedItem = page.getByRole('row').filter({ hasText: 'Sourdough Bread' }).getByRole('button', { name: 'Delete' });
  await expect(searchText).toHaveText('Sourdough Bread');
  await expect(expectedItem).toBeDisabled();
});
