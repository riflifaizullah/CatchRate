import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("heading").filter({ hasText: "Sign in to DeskLite" }).first().getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Verify ticket list status counts" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("textbox").filter({ hasText: "Email" }).first().getByRole("textbox", { name: "email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox").filter({ hasText: "Password" }).first().getByRole("textbox", { name: "password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("link").filter({ hasText: "Login" }).first().getByRole("button", { name: "login", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
  await expect(page.getByRole("row").filter({ hasText: "1-5 of 8 tickets" })).toHaveCount(5);
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate via pagination" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("navigation").filter({ hasText: "New ticket" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "ID" }).first().getByRole("textbox", { name: "Title", exact: true }).fill("Test Ticket");
  await page.getByRole("row").filter({ hasText: "Title" }).first().getByRole("textbox", { name: "Description", exact: true }).fill("Test Description");
  await page.getByRole("row").filter({ hasText: "Priority" }).first().getByRole("combobox", { name: "Priority", exact: true }).fill("Urgent");
  await page.getByRole("row").filter({ hasText: "Assignee" }).first().getByRole("textbox", { name: "Assignee", exact: true }).fill("Test User");
  await page.getByRole("row").filter({ hasText: "Updated" }).first().getByRole("textbox", { name: "Updated", exact: true }).fill("2026-11-25");
  await page.getByRole("row").filter({ hasText: "Actions" }).first().getByRole("button", { name: "Save ticket", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
  await expect(page.getByRole("row").filter({ hasText: "TK-109" }).first().getByRole("link", { name: "Ticket created", exact: true }).filter({ hasText: "Ticket created" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status and priority" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "Status" }).first().getByRole("combobox", { name: "Status", exact: true }).fill("All");
  await page.getByRole("row").filter({ hasText: "Priority" }).first().getByRole("combobox", { name: "Priority", exact: true }).fill("Urgent");
  await page.getByRole("row").filter({ hasText: "Apply filters" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-5 of 8 tickets");
  await expect(page.getByRole("row").filter({ hasText: "Open: 4" }).filter({ visible: true }).first()).toContainText("Open: 4");
  await expect(page.getByRole("row").filter({ hasText: "In Progress: 2" }).filter({ visible: true }).first()).toContainText("In Progress: 2");
  await expect(page.getByRole("row").filter({ hasText: "Resolved: 2" }).filter({ visible: true }).first()).toContainText("Resolved: 2");
  await expect(page.getByRole("row").filter({ hasText: "Priority" }).first().getByRole("combobox", { name: "Priority", exact: true }).filter({ hasText: "Urgent" }).filter({ visible: true }).first()).toContainText("Urgent");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort tickets by priority" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/login");
  await page.getByRole("textbox", { name: "email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("navigation").filter({ hasText: "Sign in" }).first().getByRole("button", { name: "submit", exact: true }).click();
  await page.goto("/tickets");
  await page.getByRole("combobox").filter({ hasText: "Priority (highest first)" }).first().getByRole("button", { name: "sort", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sorting applied", exact: true }).filter({ hasText: "Priority (highest first)" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a test description");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Test User");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate ticket form input" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "Title" }).first().getByRole("textbox", { name: "Title", exact: true }).fill("Test");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Title is required" }).filter({ visible: true }).first()).toContainText("Title is required");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("textbox").filter({ hasText: "Title is required" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Title is required" }).filter({ visible: true })).toHaveCount(0);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Edit ticket and resolve" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/TK-101/edit");
  await page.getByRole("row").filter({ hasText: "Save changes" }).first().getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("heading", { name: "main heading", exact: true }).filter({ hasText: "Ticket updated" }).filter({ visible: true }).first()).toContainText("Ticket updated");
  await expect(page.getByRole("checkbox", { name: "Status", exact: true })).toBeChecked({ checked: true });
  await expect(page.getByRole("checkbox", { name: "Resolution note", exact: true })).toBeChecked({ checked: true });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Resolution note is required when resolving a ticket" }).filter({ visible: true })).toHaveCount(0);
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket with confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button").filter({ hasText: "Login" }).first().getByRole("button", { name: "Login", exact: true }).click();
  await page.getByRole("link").filter({ hasText: "New ticket" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Delete" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("button", { name: "Confirm", exact: true }).filter({ hasText: "Confirm" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ hasText: "Cancel" }).filter({ visible: true }).first()).toBeVisible();
  await page.keyboard.press("enter");
  await expect(page.getByRole("link", { name: "Tickets", exact: true }).filter({ hasText: "Tickets" }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("link", { name: "Tickets", exact: true }).filter({ hasText: "Ticket deleted" }).filter({ visible: true })).toHaveCount(0);
});
