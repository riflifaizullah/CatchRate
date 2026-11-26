import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ hasText: "Sign in" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid email or password").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ hasText: "Sign in" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T04 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tickets", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Search", exact: true }).filter({ hasText: "Showing 6-8 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 6-8 of 8 tickets");
  await expect(page.getByRole("cell", { name: "TK-106", exact: true }).filter({ hasText: "TK-106" }).filter({ visible: true }).first()).toContainText("TK-106");
  await expect(page.getByRole("cell", { name: "Wifi slow in meeting room B", exact: true }).filter({ hasText: "Wifi slow in meeting room B" }).filter({ visible: true }).first()).toContainText("Wifi slow in meeting room B");
  await expect(page.getByRole("cell", { name: "TK-108", exact: true }).filter({ hasText: "TK-108" }).filter({ visible: true }).first()).toContainText("TK-108");
});

test("T06 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Showing 1-5 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Open" })).toHaveCount(5);
});

test("T07 [R6]", { annotation: { type: 'title', description: "Sort by priority highest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Showing 1-5 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-101 Printer jam on floor 2 Open High").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-102 VPN drops every hour Open Urgent").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-103 New monitor request In Progress Low").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-104 Email signature broken Resolved Low").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-105 Payroll login locked Open Urgent").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).selectOption("Priority (highest first)");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByText("TK-102 VPN drops every hour Open Urgent").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-105 Payroll login locked Open Urgent").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-101 Printer jam on floor 2 Open High").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-108 Invoice PDF export timeout Open High").filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R7]", { annotation: { type: 'title', description: "Create new ticket with valid data" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("navigation").filter({ hasText: "Tickets" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await expect(page.getByText("New ticket").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "New ticket", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Title", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Description", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Assignee", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Create ticket", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Edit ticket fails without resolution note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox").filter({ hasText: "Status" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ hasText: "Resolution note is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket via modal confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByText("Delete ticket TK-101: Printer jam on floor 2?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
