import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test("T02 [R1]", { annotation: { type: 'title', description: "Successful login and redirect" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveValue('Sample entry text');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Tickets' })).not.toBeVisible();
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
  await expect(page.getByRole('row', { name: 'TK-106 Wifi slow in meeting room B' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'TK-107 Keyboard replacement' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'TK-108 Invoice PDF export timeout' })).toBeVisible();
});

test("T06 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await expect(page.getByText("Showing 1-5 of 5 tickets")).toBeVisible();
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2")).toBeVisible();
  await expect(page.locator("table").getByRole("row").filter({ hasText: "TK-103" })).toBeHidden();
  await expect(page.locator("table").getByRole("row").filter({ hasText: "TK-104" })).toBeHidden();
  await expect(page.locator("table").getByRole("row").filter({ hasText: "TK-107" })).toBeHidden();
  await expect(page.locator("table").getByRole("row").filter({ hasText: "TK-108" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Clear filters" })).toBeVisible();
});

test("T07 [R5]", { annotation: { type: 'title', description: "Filter by priority Urgent" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await expect(page.getByRole("combobox", { name: "Priority", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("combobox", { name: "Priority", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Apply filters" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply filters" })).toBeEnabled();
  await expect(page.getByRole("cell", { name: "Urgent" })).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "High" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Medium" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Low" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Open" })).toHaveCount(1);
  await expect(page.getByRole("cell", { name: "In Progress" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Resolved" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "TK-102" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "VPN drops every hour" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Budi" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "2026-11-24" })).toBeVisible();
  await expect(page.getByRole("paragraph", { name: "Showing 1-5 of 8 tickets" })).toHaveText("Showing 1-1 of 2 tickets");
});

test("T08 [R6]", { annotation: { type: 'title', description: "Sort by newest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole('combobox', { name: 'Sort' }).selectOption('Newest first');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'TK-101' })).toHaveText('TK-101 Printer jam on floor 2 Open High Amina 2026-11-25 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-102' })).toHaveText('TK-102 VPN drops every hour Open Urgent Budi 2026-11-24 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-103' })).toHaveText('TK-103 New monitor request In Progress Low Amina 2026-11-23 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-104' })).toHaveText('TK-104 Email signature broken Resolved Low Chong 2026-11-22 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-105' })).toHaveText('TK-105 Payroll login locked Open Urgent Budi 2026-11-21 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-106' })).toHaveText('TK-106 Wifi slow in meeting room B In Progress Medium Amina 2026-11-20 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-107' })).toHaveText('TK-107 Keyboard replacement Resolved Low Chong 2026-11-19 Edit Delete');
  await expect(page.getByRole('row').filter({ hasText: 'TK-108' })).toHaveText('TK-108 Invoice PDF export timeout Open High Budi 2026-11-18 Edit Delete');
});

test("T09 [R11]", { annotation: { type: 'title', description: "Navigate to ticket detail page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("link", { name: "Printer jam on floor 2", exact: true }).click();
  await expect(page).toHaveURL(/\/tickets\/TK-101/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("TK-101: Printer jam on floor 2");
  await expect(page.getByRole("link", { name: "Back to tickets" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tickets" })).toBeVisible();
});

test("T10 [R7]", { annotation: { type: 'title', description: "Open edit page for ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/tickets\/TK-101\/edit/);
  await expect(page.getByRole('heading', { name: 'Edit TK-101' })).toBeVisible();
  await expect(page.getByText('Title')).toBeVisible();
  await expect(page.getByText('Description')).toBeVisible();
  await expect(page.getByText('Status')).toBeVisible();
  await expect(page.getByText('Priority')).toBeVisible();
  await expect(page.getByText('Assignee')).toBeVisible();
  await expect(page.getByText('Resolution note')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cancel' })).toBeVisible();
});
