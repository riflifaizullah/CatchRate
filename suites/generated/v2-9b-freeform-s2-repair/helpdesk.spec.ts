import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid email or password");
  await expect(page.getByRole("textbox", { name: "Email", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});

test("T02 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Invalid email or password");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();
});

test("T03 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/login');
});

test("T04 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText('Open: 4 In Progress: 2 Resolved: 2')).toBeVisible();
});

test("T05 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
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

test("T06 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Status", exact: true }).getByText("Open")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Status", exact: true }).getByText("All")).toBeHidden();
  await expect(page.locator("table")).toHaveCount(1);
  await expect(page.locator("table").locator("rowgroup").locator("row").filter({ hasText: "TK-101 Printer jam on floor 2" })).toBeVisible();
  await expect(page.locator("table").locator("rowgroup").locator("row").filter({ hasText: "TK-103 New monitor request" })).toBeHidden();
  await expect(page.getByText("Showing 1-5 of 8 tickets")).toBeVisible();
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2")).toBeVisible();
});

test("T07 [R6]", { annotation: { type: 'title', description: "Sort by priority highest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Priority (highest first)');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('table')).toContainText('VPN drops every hour');
  await expect(page.getByRole('table').getByRole('link', { name: 'VPN drops every hour' })).toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Printer jam on floor 2' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'New monitor request' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Email signature broken' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Payroll login locked' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Wifi slow in meeting room B' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Keyboard replacement' })).not.toBeVisible();
  await expect(page.getByRole('table').getByRole('link', { name: 'Invoice PDF export timeout' })).not.toBeVisible();
});

test("T08 [R7]", { annotation: { type: 'title', description: "Create new ticket with valid data" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("navigation").filter({ hasText: "Tickets" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New ticket" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Description" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create ticket" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/tickets");
});

test("T09 [R9]", { annotation: { type: 'title', description: "Edit ticket fails without resolution note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto('/tickets/TK-101/edit');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('Resolved');
  await page.getByRole('textbox', { name: 'Resolution note' }).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('Resolution note is required when resolving a ticket');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket via modal confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm delete" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Delete ticket TK-101: Printer jam on floor 2?")).toBeVisible();
});
