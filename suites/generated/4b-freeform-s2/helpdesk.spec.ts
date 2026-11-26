import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Test login redirect" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/login');
});

test("T02 [R1]", { annotation: { type: 'title', description: "Test login success" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('agent@desklite.local');
  await page.getByRole('textbox', { name: 'Password' }).fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByRole('status', { name: 'Open' })).toHaveText('4');
});

test("T04 [R2]", { annotation: { type: 'title', description: "Test logout redirect" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T05 [R3]", { annotation: { type: 'title', description: "Test global status counts" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
  await expect(page.getByText('Showing 1-5 of 8 tickets')).toBeVisible();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
});

test("T07 [R5]", { annotation: { type: 'title', description: "Test filter application" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  const statusFilter = page.getByRole('combobox', { name: 'Status' });
  const priorityFilter = page.getByRole('combobox', { name: 'Priority' });
  const searchInput = page.getByRole('textbox', { name: 'Search' });
  const sortFilter = page.getByRole('combobox', { name: 'Sort' });
  const applyFiltersBtn = page.getByRole('button', { name: 'Apply filters' });
  const clearFiltersLink = page.getByRole('link', { name: 'Clear filters' });
  const statusCount = page.getByText('Open: 4 In Progress: 2 Resolved: 2');
  const pageRange = page.getByText('Showing 1-5 of 8 tickets');
  const applyFiltersAction = await applyFiltersBtn.click();
  await expect(page).toHaveURL(/\/tickets\?status=All&priority=All&search=&sort=newest/);
  await expect(statusCount).toBeVisible();
  await expect(pageRange).toBeVisible();
  await clearFiltersLink.click();
  await expect(page).toHaveURL('/tickets');
});

test("T08 [R5]", { annotation: { type: 'title', description: "Test filter clear" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  const clearFiltersLink = page.getByRole('link', { name: 'Clear filters' });
  await clearFiltersLink.click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByRole('combobox', { name: 'Status' })).toContainText('All');
  await expect(page.getByRole('combobox', { name: 'Priority' })).toContainText('All');
  await expect(page.getByRole('combobox', { name: 'Sort' })).toContainText('Newest first');
});

test("T10 [R7]", { annotation: { type: 'title', description: "Test ticket creation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByRole('textbox', { name: 'Title' }).fill('Test ticket title');
  await page.getByRole('textbox', { name: 'Description' }).fill('This is a test description for ticket creation.');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('Low');
  await page.getByRole('textbox', { name: 'Assignee' }).fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page).toHaveURL(/\/tickets\/TK-109$/);
  await expect(page.getByRole('heading', { name: 'Ticket created' })).toBeVisible();
  await expect(page.getByRole('alert')).not.toBeVisible();
  await page.goto('/tickets');
  await expect(page.getByRole('row').filter({ hasText: 'TK-109' })).toHaveCount(1);
});
