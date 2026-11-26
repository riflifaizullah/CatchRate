import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Test invalid login credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("wrong@example.com");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R1]", { annotation: { type: 'title', description: "Test successful authentication" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
  await expect(page.getByRole("status").filter({ hasText: "Open: 4" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Test ticket list global counts" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Showing 1-5 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Page 1 of 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Next", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Test pagination navigation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "Showing 6-8 of 8 tickets" }).first().getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets?status=All&priority=All&search=&sort=newest&page=2");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Test filter combination logic" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Open: 2 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R7]", { annotation: { type: 'title', description: "Test ticket creation flow" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Server outage");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Critical server down affecting all users");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Amina");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ticket created" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R8]", { annotation: { type: 'title', description: "Test title length validation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("ab");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Test description");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Medium");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Agent");
  await page.getByRole("button", { name: "Create ticket", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Title must be at least 5 characters" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R9]", { annotation: { type: 'title', description: "Test resolution note requirement" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/TK-101/edit");
  await page.getByRole("textbox", { name: "Resolution note", exact: true }).fill("Test resolution note");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("button", { name: "Save changes", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Resolution note is required when resolving a ticket" }).filter({ visible: true }).first()).toContainText("Resolution note is required when resolving a ticket");
});

test("T09 [R10]", { annotation: { type: 'title', description: "Test delete ticket confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101 Printer jam on floor 2 Open High Amina 2026-11-25 Edit Delete" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Test 404 handling for unknown ticket" } }, async ({ page }) => {
  await page.goto("/tickets/TK-999");
  await expect(page.getByRole("heading").filter({ hasText: "Ticket not found" }).filter({ visible: true }).first()).toContainText("Ticket not found");
});
