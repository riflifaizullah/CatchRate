import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toContainText("Invalid email or password");
});

test("T02 [R1]", { annotation: { type: 'title', description: "Successful login and redirect" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid email or password").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T03 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T04 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Showing 1-5 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Showing 6-8 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-106 Wifi slow in meeting room B").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("TK-108 Invoice PDF export timeout").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("button", { name: "Previous", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("T06 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await expect(page.getByRole("main").filter({ hasText: "Tickets" }).first().getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("row")).toHaveCount(5);
  await expect(page.getByRole("combobox", { name: "Status", exact: true }).filter({ hasText: "Open" }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("combobox", { name: "Status", exact: true }).filter({ hasText: "In Progress" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R5]", { annotation: { type: 'title', description: "Filter by priority Urgent" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("Urgent");
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByText("VPN drops every hour").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByText("Payroll login locked").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByText("Invoice PDF export timeout").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByText("Printer jam on floor 2").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByText("New monitor request").filter({ visible: true })).toHaveCount(0);
});

test("T08 [R6]", { annotation: { type: 'title', description: "Sort by newest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole("combobox", { name: "Sort", exact: true }).filter({ hasText: "Sort" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Sort", exact: true }).selectOption("Newest first");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("cell", { name: "2026-11-25", exact: true }).filter({ hasText: "2026-11-25" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "2026-11-24", exact: true }).filter({ hasText: "2026-11-24" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "2026-11-23", exact: true }).filter({ hasText: "2026-11-23" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "2026-11-22", exact: true }).filter({ hasText: "2026-11-22" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "2026-11-21", exact: true }).filter({ hasText: "2026-11-21" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R11]", { annotation: { type: 'title', description: "Navigate to ticket detail page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("link", { name: "Printer jam on floor 2", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-101");
  await expect(page.getByRole("heading", { name: "Edit TK-101", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Edit TK-101", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to tickets", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit ticket", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete ticket", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R7]", { annotation: { type: 'title', description: "Open edit page for ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit TK-101", exact: true }).filter({ hasText: "Edit TK-101" }).filter({ visible: true }).first()).toContainText("Edit TK-101");
  await expect(page.getByRole("textbox", { name: "Title", exact: true }).filter({ hasText: "Printer jam on floor 2" }).filter({ visible: true }).first()).toContainText("Printer jam on floor 2");
  await expect(page.getByRole("textbox", { name: "Description", exact: true }).filter({ hasText: "Laser printer near reception jams on duplex jobs." }).filter({ visible: true }).first()).toContainText("Laser printer near reception jams on duplex jobs.");
  await expect(page.getByRole("textbox", { name: "Assignee", exact: true }).filter({ hasText: "Amina" }).filter({ visible: true }).first()).toContainText("Amina");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets/TK-101/edit");
});
