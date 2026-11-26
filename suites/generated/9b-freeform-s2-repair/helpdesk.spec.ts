import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out ends session" } }, async ({ page }) => {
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
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page).toHaveURL('/tickets?page=2');
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Open');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Showing 1-4 of 4 tickets')).toBeVisible();
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Printer jam on floor 2' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'VPN drops every hour' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Payroll login locked' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invoice PDF export timeout' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'New monitor request' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Email signature broken' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Wifi slow in meeting room B' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Keyboard replacement' })).toBeHidden();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority highest" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Priority (highest first)');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('table').getByRole('cell', { name: 'Urgent' })).toHaveCount(2);
  await expect(page.getByRole('table').getByRole('cell', { name: 'High' })).toHaveCount(2);
  await expect(page.getByRole('table').getByRole('cell', { name: 'Medium' })).toHaveCount(1);
  await expect(page.getByRole('table').getByRole('cell', { name: 'Low' })).toHaveCount(1);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket successfully" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('link', { name: 'New ticket' }).first().click();
  await expect(page).toHaveURL('/tickets/new');
  await page.getByLabel('Title').fill('New printer issue');
  await page.getByLabel('Description').fill('The main office printer is out of toner and needs replacement.');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('High');
  await page.getByLabel('Assignee').fill('Budi');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page).toHaveURL('/tickets/TK-109');
  await expect(page.getByRole('heading', { name: 'TK-109' })).toBeVisible();
  await expect(page.getByText('New printer issue')).toBeVisible();
  await expect(page.getByText('The main office printer is out of toner and needs replacement.')).toBeVisible();
  await expect(page.getByText('High')).toBeVisible();
  await expect(page.getByText('Budi')).toBeVisible();
  await expect(page.getByText('Open')).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Edit title too short" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit');
  await page.getByLabel('Title').fill('ab');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Title must be at least 5 characters');
  await expect(page.getByLabel('Title')).toHaveValue('ab');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required when resolving a ticket');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Confirm delete ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets');
  await page.getByRole('row').filter({ hasText: 'TK-101' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page).toHaveURL('/tickets');
  await expect(page.getByText('Ticket deleted')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'TK-101' })).toBeHidden();
  await expect(page.getByText('Open: 3 In Progress: 2 Resolved: 2')).toBeVisible();
});
