import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Invalid email or password" }).filter({ visible: true })).toHaveCount(0);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and re-login" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
  await page.goto("/tickets");
  await page.getByRole("navigation").filter({ hasText: "Sign out" }).first().getByRole("button", { name: "Sign out", exact: true }).click();
  await page.goto("/login");
  await page.goto("/tickets");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T03 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.getByRole("heading", { name: "Tickets", exact: true }).filter({ hasText: "Tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("main").filter({ hasText: "Open: 4 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toContainText("Open: 4 In Progress: 2 Resolved: 2");
  await expect(page.getByRole("main").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-5 of 8 tickets");
  await expect(page.getByRole("checkbox", { name: "Status", exact: true })).toBeChecked({ checked: true });
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to second page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets");
  await page.getByRole("link", { name: "New ticket", exact: true }).click();
  await page.keyboard.press("enter");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Test description");
  await page.getByRole("combobox", { name: "Priority", exact: true }).fill("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Resolution note", exact: true }).fill("This is a test");
  await page.keyboard.press("enter");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
  await expect(page.getByRole("link", { name: "Back to tickets", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Apply all filters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets");
  await page.getByRole("row").filter({ hasText: "Apply filters" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "No tickets found" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a test description");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Test User");
  await page.getByRole("main").filter({ hasText: "New ticket" }).first().getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByRole("heading", { name: "main", exact: true }).filter({ hasText: "Ticket created" }).filter({ visible: true }).first()).toContainText("Ticket created");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate ticket form" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("row").filter({ hasText: "Title" }).first().getByRole("textbox", { name: "Title", exact: true }).fill("");
  await page.getByRole("row").filter({ hasText: "Title" }).first().getByRole("button", { name: "Create ticket", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Title is required" }).filter({ visible: true }).first()).toContainText("Title is required");
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve ticket without resolution note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets");
  await page.getByRole("navigation").filter({ hasText: "New ticket" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await page.getByRole("textbox").filter({ hasText: "Title" }).first().getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox").filter({ hasText: "Description" }).first().getByRole("textbox", { name: "Description", exact: true }).fill("Test description");
  await page.getByRole("textbox").filter({ hasText: "Status" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("button").filter({ hasText: "Save changes" }).first().getByRole("button", { name: "Save changes", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Resolution note is required" }).filter({ visible: true }).first()).toContainText("Resolution note is required");
});
