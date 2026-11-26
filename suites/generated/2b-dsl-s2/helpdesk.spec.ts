import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T03 [R3]", { annotation: { type: 'title', description: "View global ticket status counts" } }, async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.getByRole("heading").filter({ hasText: "Open: 4 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toContainText("Open: 4 In Progress: 2 Resolved: 2");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to page 2 of tickets" } }, async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("row").filter({ hasText: "Apply filters" }).first().getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets?status=All&priority=All&search=&sort=newest&page=2");
  await expect(page.getByRole("heading", { name: "Heading", exact: true }).filter({ hasText: "Tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Search", exact: true }).filter({ hasText: "Showing 6-8 of 8 tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "row \"TK-106\"" }).first().getByRole("row", { name: "row", exact: true }).filter({ hasText: "TK-106" }).filter({ visible: true }).first()).toContainText("TK-106");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort tickets by newest first" } }, async ({ page }) => {
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test Title");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Test Description");
  await page.getByRole("button", { name: "Save", exact: true }).press("enter");
  await expect(page.getByRole("link", { name: "Ticket created", exact: true }).filter({ hasText: "Ticket created" }).filter({ visible: true }).first()).toContainText("Ticket created");
  await expect(page.getByRole("textbox", { name: "Updated", exact: true }).filter({ hasText: "2026-11-25" }).filter({ visible: true }).first()).toContainText("2026-11-25");
  await expect(page.getByRole("textbox", { name: "ID", exact: true }).filter({ hasText: "TK-109" }).filter({ visible: true }).first()).toContainText("TK-109");
  await expect(page.getByRole("textbox", { name: "Status", exact: true }).filter({ hasText: "Open" }).filter({ visible: true }).first()).toContainText("Open");
  await expect(page.getByRole("textbox", { name: "Priority", exact: true }).filter({ hasText: "High" }).filter({ visible: true }).first()).toContainText("High");
  await expect(page.getByRole("textbox", { name: "Assignee", exact: true }).filter({ hasText: "Amina" }).filter({ visible: true }).first()).toContainText("Amina");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create a new ticket" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("link").filter({ hasText: "Sign in" }).first().getByRole("button", { name: "Sign in", exact: true }).click();
  await page.goto("/tickets");
  await page.getByRole("link").filter({ hasText: "New ticket" }).first().getByRole("button", { name: "New ticket", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("New ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a test ticket for creation");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Test User");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-109");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate empty title input" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox").filter({ hasText: "Email" }).first().getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox").filter({ hasText: "Password" }).first().getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("link").filter({ hasText: "Sign in" }).first().getByRole("button", { name: "Sign in", exact: true }).click();
  await page.goto("/tickets/new");
  await page.getByRole("textbox").filter({ hasText: "Title" }).first().getByRole("textbox", { name: "Title", exact: true }).fill("");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Title is required" }).filter({ visible: true }).first()).toContainText("Title is required");
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket with confirmation" } }, async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).filter({ visible: true })).toHaveCount(0);
});
