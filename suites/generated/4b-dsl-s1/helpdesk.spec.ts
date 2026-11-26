import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
});

test("T02 [R1]", { annotation: { type: 'title', description: "Login with invalid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("main").filter({ hasText: "Sign in to DeskLite" }).first().getByRole("textbox", { name: "Email", exact: true }).fill("invalid@desklite.local");
  await page.getByRole("main").filter({ hasText: "Sign in to DeskLite" }).first().getByRole("textbox", { name: "Password", exact: true }).fill("wrong-password");
  await page.getByRole("main").filter({ hasText: "Sign in to DeskLite" }).first().getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R2]", { annotation: { type: 'title', description: "Sign out and redirect" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T04 [R3]", { annotation: { type: 'title', description: "Global status counters display" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole("heading", { name: "Tickets", exact: true }).filter({ hasText: "Tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Open: 4 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Page 1 of 2" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R4]", { annotation: { type: 'title', description: "Pagination navigation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tickets", exact: true }).filter({ hasText: "Tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Showing 6-8 of 8 tickets" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "ID Title Status" }).first().getByRole("row")).toHaveCount(3);
});

test("T06 [R5]", { annotation: { type: 'title', description: "Filter tickets by status" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await page.getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Open: 4 In Progress: 0 Resolved: 0" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R6]", { annotation: { type: 'title', description: "Sort tickets by priority" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).selectOption("Priority (highest first)");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["VPN drops every hour", "Invoice PDF export timeout", "Printer jam on floor 2", "Email signature broken", "New monitor request"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T08 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a test ticket");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("High");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Amina");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ticket created" }).filter({ visible: true }).first()).toContainText("Ticket created");
});

test("T09 [R8]", { annotation: { type: 'title', description: "Form validation on new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.goto("/tickets/new");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Title is required" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket with confirmation" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("cell").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
});
