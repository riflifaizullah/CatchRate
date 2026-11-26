import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("agent@desklite.local");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("desk-pass-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out ends session" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T03 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tickets", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByRole("status").filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-5 of 8 tickets");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Showing 6-8 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 6-8 of 8 tickets");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("row")).toHaveCount(4);
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority highest" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).selectOption("Priority (highest first)");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["Urgent", "High", "Medium", "Low", "Open"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket successfully" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("link").filter({ hasText: "New ticket" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("TK-109 test ticket");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("This is a new ticket for testing purposes.");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("High");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Amina");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByText("Ticket created").filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Edit title too short" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("A");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Title must be at least 5 characters" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Status", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Resolution note is required when resolving a ticket" }).filter({ visible: true }).first()).toContainText("Resolution note is required when resolving a ticket");
});

test("T10 [R10]", { annotation: { type: 'title', description: "Confirm delete ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm", exact: true }).filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ticket deleted" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Edit" })).toHaveCount(7);
});
