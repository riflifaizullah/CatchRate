import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T03 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole('status')).toContainText('Open: 4 In Progress: 2 Resolved: 2');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to second page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page).toHaveURL('/tickets?page=2');
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'TK-106' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by Open status" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Open');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('status').first()).toHaveText('Open');
  await expect(page.getByRole('status').nth(1)).toHaveText('Open');
  await expect(page.getByRole('status').nth(2)).toHaveText('Open');
  await expect(page.getByRole('status').nth(3)).toHaveText('Open');
  await expect(page.getByRole('status').nth(4)).toHaveText('In Progress');
  await expect(page.getByRole('status').nth(5)).toHaveText('Resolved');
  await expect(page.getByText('Showing 1-5 of 4 tickets')).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket with valid data" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByLabel('Title').fill('New keyboard');
  await page.getByLabel('Description').fill('Replacement needed for broken keyboard');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('High');
  await page.getByLabel('Assignee').fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page).toHaveURL(/\/tickets\/TK-109$/);
  await expect(page.getByRole('alert')).toContainText('Ticket created');
  await expect(page.getByRole('link', { name: 'Back to tickets' })).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate empty title on edit" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('/tickets');
  await page.getByRole('button', { name: 'New ticket' }).click();
  await page.goto('/tickets/TK-101/edit');
  await expect(page).toHaveURL('/tickets/TK-101/edit');
  await page.getByLabel('Title').fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Title is required');
  await expect(page.getByLabel('Title')).toHaveValue('');
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL('/tickets/TK-101/edit');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve ticket without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('link', { name: 'TK-101' }).first().click();
  await expect(page).toHaveURL('/tickets/TK-101');
  await page.getByRole('link', { name: 'Edit' }).first().click();
  await expect(page).toHaveURL('/tickets/TK-101/edit');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required');
  await expect(page.getByRole('textbox', { name: 'Resolution note' })).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket and confirm" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByText('Ticket deleted')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Open' })).toHaveCount(3);
});
