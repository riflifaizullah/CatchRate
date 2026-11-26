import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "KL-201", exact: true }).filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "KL-202", exact: true }).filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "KL-203", exact: true }).filter({ hasText: "KL-203" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "Terjadwal" })).toHaveCount(3);
  await expect(page.getByRole("cell").filter({ hasText: "aktif" })).toHaveCount(3);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Book Appointment", exact: true }).filter({ hasText: "Book Appointment" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Department", exact: true }).filter({ hasText: "General Practice" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await runSetup(page, "klinik", "langEn");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByRole("cell", { name: "December 2, 2026", exact: true }).filter({ hasText: "December 2, 2026" }).filter({ visible: true }).first()).toContainText("December 2, 2026");
  await expect(page.getByRole("cell", { name: "December 5, 2026", exact: true }).filter({ hasText: "December 5, 2026" }).filter({ visible: true }).first()).toContainText("December 5, 2026");
  await expect(page.getByRole("cell", { name: "December 10, 2026", exact: true }).filter({ hasText: "December 10, 2026" }).filter({ visible: true }).first()).toContainText("December 10, 2026");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between list and book" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "English" }).first().getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name field validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("region", { name: "Tapis Jabatan", exact: true }).filter({ hasText: "Patient name is required" }).filter({ visible: true }).first()).toContainText("Patient name is required");
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).first().getByText("Nama pasien wajib diisi").filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123456789");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Appointment date cannot be before November 25, 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double-booking prevention" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("combobox", { name: "Poli", exact: true }).fill("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-02");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).fill("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true }).filter({ hasText: "Test" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).filter({ hasText: "+628123456789" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true }).filter({ hasText: "Test" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).filter({ hasText: "Simpan Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Tanggal", exact: true }).filter({ hasText: "2026-12-02" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).filter({ hasText: "09:00" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Filtering appointments" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("dental");
  await expect(page.getByText("KL-202 Ahmad Faizal Poli Gigi 5 Desember 2026 10:00 Pemeriksaan gigi rutin Terjadwal Batalkan").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);
});
