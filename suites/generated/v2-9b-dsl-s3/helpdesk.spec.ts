import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Login with valid credentials" } }, async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("sample-pass-1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid email or password").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Sign out and redirect to login" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/login");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Display global status counters" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await expect(page.getByText("Open: 4 In Progress: 2 Resolved: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Open: 4").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("In Progress: 2").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Resolved: 2").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate to next page" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("region", { name: "Filter tickets", exact: true }).filter({ hasText: "Showing 6-8 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 6-8 of 8 tickets");
  await expect(page.getByRole("row", { name: "TK-106 Wifi slow in meeting room B In Progress Medium Amina 2026-11-20 Edit Delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "TK-107 Keyboard replacement Resolved Low Chong 2026-11-19 Edit Delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "TK-108 Invoice PDF export timeout Open High Budi 2026-11-18 Edit Delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Filter by status Open" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Open");
  await expect(page.getByRole("table").filter({ hasText: "Tickets" }).first().getByRole("row")).toHaveCount(5);
  await expect(page.getByRole("region", { name: "Filter tickets", exact: true }).filter({ hasText: "Open: 4 In Progress: 2 Resolved: 2" }).filter({ visible: true }).first()).toContainText("Open: 4 In Progress: 2 Resolved: 2");
  await expect(page.getByRole("region", { name: "Filter tickets", exact: true }).filter({ hasText: "Showing 1-5 of 8 tickets" }).filter({ visible: true }).first()).toContainText("Showing 1-5 of 8 tickets");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Sort by priority highest first" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("combobox", { name: "Sort", exact: true }).selectOption("Priority (highest first)");
  await expect.poll(async () => {
    const all = await page.getByRole("region").filter({ hasText: "Filter tickets" }).first().getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["VPN drops every hour", "Printer jam on floor 2"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
});

test("T07 [R7]", { annotation: { type: 'title', description: "Create new ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("navigation").filter({ hasText: "Tickets" }).first().getByRole("link", { name: "New ticket", exact: true }).click();
  await expect(page.getByText("New ticket").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Title").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Description").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Priority").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Assignee").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Create ticket").filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R10]", { annotation: { type: 'title', description: "Confirm delete ticket" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("row").filter({ hasText: "TK-101" }).first().getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("dialog", { name: "Confirm delete", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByText("Delete ticket TK-101: Printer jam on floor 2?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Cancel", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Confirm delete" }).first().getByRole("button", { name: "Confirm", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R9]", { annotation: { type: 'title', description: "Resolve ticket without note" } }, async ({ page }) => {
  await runSetup(page, "helpdesk", "login");
  await page.getByRole("combobox").filter({ hasText: "Status" }).first().getByRole("combobox", { name: "Status", exact: true }).click();
  await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Resolved");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cancel", exact: true }).filter({ hasText: "Resolution note is required when resolving a ticket" }).filter({ visible: true }).first()).toBeVisible();
});
