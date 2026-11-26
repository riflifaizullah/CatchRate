import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T03 [R3]", { annotation: { type: 'title', description: "View global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Showing 1-5 of 8 tickets").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by Open status" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("button", { name: "Apply filters", exact: true }).click();
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("row")).toHaveCount(5);
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority descending" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).selectOption("Priority (highest first)");
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["VPN drops every hour", "Printer jam on floor 2", "New monitor request", "Payroll login locked", "Wifi slow in meeting room B"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket with valid data" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("link", { name: "New ticket", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("New monitor request");
  await page.getByRole("textbox", { name: "Description", exact: true }).fill("Wifi is slow in meeting room B");
  await page.getByRole("combobox", { name: "Priority", exact: true }).selectOption("High");
  await page.getByRole("textbox", { name: "Assignee", exact: true }).fill("Amina");
  await page.getByRole("button", { name: "Create ticket", exact: true }).click();
  await expect(page.getByText("Ticket created").filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Resolve ticket without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("textbox").filter({ hasText: "Resolution note" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("textbox").filter({ hasText: "Resolution note" }).first().getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("textbox").filter({ hasText: "Resolution note" }).first().getByRole("combobox", { name: "Status", exact: true }).press("Enter");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Resolution note is required when resolving a ticket" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Delete ticket and confirm" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("cell").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Confirm", exact: true }).filter({ hasText: "Confirm delete" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/tickets");
  await expect(page.getByText("Ticket deleted").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "TK" })).toHaveCount(7);
});
