import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T02 [R1]", { annotation: { type: 'title', description: "Test successful authentication" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByRole('status', { name: 'Open' })).toHaveCount(4);
  await expect(page.getByRole('status', { name: 'In Progress' })).toHaveCount(2);
  await expect(page.getByRole('status', { name: 'Resolved' })).toHaveCount(2);
  await expect(page.getByRole('status', { name: 'Showing 1-5 of 8 tickets' })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Test ticket list global counts" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
  await expect(page.getByText('Showing 1-5 of 8 tickets')).toBeVisible();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Test pagination navigation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
  const nextButton = page.getByRole('button', { name: 'Next' });
  await expect(nextButton).toBeEnabled();
  await nextButton.click();
  await expect(page).toHaveURL(/\/tickets\?status=All&priority=All&search=&sort=newest&page=2/);
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
});

test("T06 [R7]", { annotation: { type: 'title', description: "Test ticket creation flow" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('High');
  await page.getByRole('textbox', { name: 'Title' }).fill('Test ticket title');
  await page.getByRole('textbox', { name: 'Description' }).fill('This is a test description for creating a ticket.');
  await page.getByRole('textbox', { name: 'Assignee' }).fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page).toHaveURL('/tickets/TK-109');
  await expect(page.getByText('Ticket created')).toBeVisible();
});

test("T07 [R8]", { annotation: { type: 'title', description: "Test title length validation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByRole('textbox', { name: 'Title' }).fill('Hi');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('Medium');
  await page.getByRole('textbox', { name: 'Assignee' }).fill('Amina');
  await page.getByRole('textbox', { name: 'Description' }).fill('Test');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page.getByRole('alert')).toHaveText('Title must be at least 5 characters');
});

test("T08 [R9]", { annotation: { type: 'title', description: "Test resolution note requirement" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit');
  const statusCombobox = page.getByRole('combobox', { name: 'Status' });
  await statusCombobox.click();
  await expect(statusCombobox).toBeVisible();
  await statusCombobox.selectOption('Resolved');
  const resolutionNoteInput = page.getByLabel('Resolution note');
  await expect(resolutionNoteInput).toBeVisible();
  await resolutionNoteInput.fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required when resolving a ticket');
  await expect(page.getByText('Title')).toBeVisible();
  await expect(page.getByText('Description')).toBeVisible();
  await expect(page.getByText('Status')).toBeVisible();
  await expect(page.getByText('Priority')).toBeVisible();
  await expect(page.getByText('Assignee')).toBeVisible();
  await expect(page.getByText('Resolution note')).toBeVisible();
});

test("T09 [R10]", { annotation: { type: 'title', description: "Test delete ticket confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('row').filter({ hasText: 'TK-101' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Test 404 handling for unknown ticket" } }, async ({ page }) => {
  await page.goto('/tickets/TK-999');
  await expect(page.getByRole('heading', { name: 'Ticket not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to tickets' })).toBeVisible();
});
