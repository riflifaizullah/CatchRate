import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveURL('/login');
  await page.getByLabel('Email').fill('agent@desklite.local');
  await page.getByLabel('Password').fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/tickets');
});

test("T02 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill('wrong@email.com');
  await page.getByRole('textbox', { name: 'Password' }).fill('wrong-pass');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
});

test("T03 [R2]", { annotation: { type: 'title', description: "Sign out and redirect" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T05 [R4]", { annotation: { type: 'title', description: "Pagination navigation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
});

test("T06 [R5]", { annotation: { type: 'title', description: "Filter tickets by status" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Open');
  await expect(page.getByRole('status')).toContainText('Open: 4 In Progress: 0 Resolved: 0');
  await expect(page.getByRole('status')).toHaveCount(3);
  await expect(page.getByText('Showing 1-4 of 8 tickets')).toBeVisible();
});

test("T07 [R6]", { annotation: { type: 'title', description: "Sort tickets by priority" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Priority (highest first)');
  await expect(page.getByRole('status')).toHaveText('Open: 4 In Progress: 2 Resolved: 2');
});

test("T08 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByRole('textbox', { name: 'Title' }).fill('Test ticket title');
  await page.getByRole('textbox', { name: 'Description' }).fill('This is a test description for TK-109');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('High');
  await page.getByRole('textbox', { name: 'Assignee' }).fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page).toHaveURL('/tickets/TK-109');
  await expect(page.getByRole('alert', { name: 'Ticket created' })).toBeVisible();
});

test("T09 [R8]", { annotation: { type: 'title', description: "Form validation on new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByRole('textbox', { name: 'Title' }).fill('');
  await page.getByRole('combobox', { name: 'Priority' }).selectOption('Medium');
  await page.getByRole('textbox', { name: 'Assignee' }).fill('Amina');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page.getByRole('alert')).toContainText('Title is required');
});
