import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Test login redirect" } }, async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
  await expect(page.getByRole("heading", { name: "Sign in to DeskLite", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.goto("/tickets");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R1]", { annotation: { type: 'title', description: "Test login success" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
});

test("T03 [R1]", { annotation: { type: 'title', description: "Test login failure" } }, async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("textbox", { name: "Password", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R2]", { annotation: { type: 'title', description: "Test logout redirect" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T05 [R3]", { annotation: { type: 'title', description: "Test global status counts" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole("status").filter({ hasText: "Open: 4 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Page 1 of 2" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R4]", { annotation: { type: 'title', description: "Test pagination navigation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("button", { name: "Previous", exact: true }).click();
  await page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("button", { name: "Previous", exact: true }).click();
  await page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets?status=All&priority=All&search=&sort=newest&page=2");
});

test("T07 [R5]", { annotation: { type: 'title', description: "Test filter application" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Priority", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets?status=Open&priority=Urgent&sort=newest");
  await expect(page.getByRole("status").filter({ hasText: "Showing 1-0 of 2 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-0 of 2 tickets");
});

test("T08 [R5]", { annotation: { type: 'title', description: "Test filter clear" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("link", { name: "Clear filters", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
  await expect(page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Priority", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-5 of 8 tickets");
});

test("T10 [R7]", { annotation: { type: 'title', description: "Test ticket creation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a test ticket for R7");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Amina");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ticket created", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
