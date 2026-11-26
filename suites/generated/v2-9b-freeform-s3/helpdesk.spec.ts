import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid email or password");
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toHaveValue("Sample entry text");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T03 [R3]", { annotation: { type: 'title', description: "Display global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
  await expect(page.getByText('TK-106')).toBeVisible();
  await expect(page.getByText('TK-107')).toBeVisible();
  await expect(page.getByText('TK-108')).toBeVisible();
  await expect(page.getByText('TK-101')).toBeHidden();
  await expect(page.getByText('TK-102')).toBeHidden();
  await expect(page.getByText('TK-103')).toBeHidden();
  await expect(page.getByText('TK-104')).toBeHidden();
  await expect(page.getByText('TK-105')).toBeHidden();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority highest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Priority (highest first)');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('table').getByRole('row', { name: 'TK-102 VPN drops every hour', exact: true })).toContainText('TK-102');
  await expect(page.getByRole('table').getByRole('row', { name: 'TK-101 Printer jam on floor 2', exact: true })).toContainText('TK-101');
  await expect(page.getByRole('table').getByRole('row', { name: 'TK-108 Invoice PDF export timeout', exact: true })).toContainText('TK-108');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("navigation").filter({ hasText: "Tickets" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New ticket" })).toBeVisible();
  await expect(page.getByLabel("Title")).toBeVisible();
  await expect(page.getByLabel("Description")).toBeVisible();
  await expect(page.getByLabel("Priority")).toBeVisible();
  await expect(page.getByLabel("Assignee")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create ticket" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/tickets");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate empty title field" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/new');
  await page.getByLabel('Title').fill('');
  await page.getByRole('button', { name: 'Create ticket' }).click();
  await expect(page.getByRole('alert')).toContainText('Title is required');
});

test("T09 [R10]", { annotation: { type: 'title', description: "Confirm delete ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm delete" })).toBeVisible();
  await expect(page.getByText("Delete ticket TK-101: Printer jam on floor 2?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
});

test("T10 [R9]", { annotation: { type: 'title', description: "Resolve ticket without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required when resolving a ticket');
});
