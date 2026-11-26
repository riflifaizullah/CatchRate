import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto('/login', { waitUntil: 'networkidle' });

  const loginPage = page.locator('text:Sign in to DeskLite');
  await loginPage.click();

  const emailInput = page.locator('text:Email').getByRole('textbox');
  const passwordInput = page.locator('text:Password').getByRole('textbox');
  const signInButton = page.locator('text:Sign in').getByRole('button');

  await emailInput.fill('agent@desklite.local');
  await passwordInput.fill('desk-pass-2026');

  await signInButton.click();

  await expect(page.locator('text:Invalid email or password')).toHaveCount(1);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new', { waitUntil: 'networkidle' });

  const titleInput = page.getByRole('textbox', { name: 'Title' });
  const descInput = page.getByRole('textbox', { name: 'Description' });
  const priorityInput = page.getByRole('combobox', { name: 'Priority' });
  const assigneeInput = page.getByRole('textbox', { name: 'Assignee' });
  const createBtn = page.getByRole('button', { name: 'Create ticket' });

  await titleInput.fill('New ticket');
  await descInput.fill('Test description');
  await priorityInput.selectOption('Medium');
  await assigneeInput.fill('Test User');

  await createBtn.click();

  await expect(page.getByRole('status')).toHaveText('Ticket created');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve ticket without resolution note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit', { waitUntil: 'networkidle' });

  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');

  await page.getByRole('textbox', { name: 'Resolution note' }).fill('');

  await page.getByRole('button', { name: 'Save changes' }).click();

  await page.waitForURL('/tickets/TK-101');

  await expect(page.getByRole('alert')).toHaveText('Resolution note is required when resolving a ticket');
});
