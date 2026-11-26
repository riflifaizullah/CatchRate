import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status and priority" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets?status=All&priority=All&search=&sort=newest');
  await expect(page.getByRole('combobox', { name: 'Status' })).toHaveText('All');
  await expect(page.getByRole('combobox', { name: 'Priority' })).toHaveText('All');
  await expect(page.getByRole('combobox', { name: 'Sort' })).toHaveText('Newest first');
  await expect(page.getByRole('button', { name: 'Apply filters' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeDisabled();
});
