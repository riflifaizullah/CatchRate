import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T03 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/\/tickets/);
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Open');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Open: 4')).toBeVisible();
  await expect(page.getByText('In Progress: 0')).toBeVisible();
  await expect(page.getByText('Resolved: 0')).toBeVisible();
  await expect(page.getByText('Showing 1-5 of 4 tickets')).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority highest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Priority (highest first)');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('table').getByRole('row').first().getByText('TK-102')).toBeVisible();
  await expect(page.getByRole('table').getByRole('row').nth(1).getByText('TK-101')).toBeVisible();
  await expect(page.getByRole('table').getByRole('row').nth(2).getByText('TK-106')).toBeVisible();
  await expect(page.getByRole('table').getByRole('row').nth(3).getByText('TK-103')).toBeVisible();
  await expect(page.getByRole('table').getByRole('row').nth(4).getByText('TK-108')).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('link', { name: 'New ticket' }).click();
  await expect(page).toHaveURL('/tickets/new');
  await page.getByLabel('Title').fill('New ticket title');
  await page.getByLabel('Description').fill('This is a new ticket description.');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('High');
  await page.getByLabel('Assignee').fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page.getByRole('alert')).toContainText('Ticket created');
  await expect(page).toHaveURL('/tickets/TK-109');
  await expect(page.getByRole('status')).toContainText('Open');
  await expect(page.getByText('TK-109')).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve ticket with missing note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('row').filter({ hasText: 'TK-101' }).getByRole('link', { name: 'Edit' }).click();
  await expect(page).toHaveURL('/tickets/TK-101/edit');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');
  await page.getByRole('textbox', { name: 'Resolution note' }).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required when resolving a ticket');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket with confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByText('Ticket deleted')).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
});
