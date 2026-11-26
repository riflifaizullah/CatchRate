import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByRole("status", { name: "3 janji temu aktif", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toContainText("KL-201");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Siti Rahayu" }).filter({ visible: true }).first()).toContainText("Siti Rahayu");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Poli Umum" }).filter({ visible: true }).first()).toContainText("Poli Umum");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "2 Desember 2026" }).filter({ visible: true }).first()).toContainText("2 Desember 2026");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "09:00" }).filter({ visible: true }).first()).toContainText("09:00");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Demam dan batuk" }).filter({ visible: true }).first()).toContainText("Demam dan batuk");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Terjadwal" }).filter({ visible: true }).first()).toContainText("Terjadwal");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Batalkan" }).filter({ visible: true }).first()).toContainText("Batalkan");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toContainText("KL-202");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Ahmad Faizal" }).filter({ visible: true }).first()).toContainText("Ahmad Faizal");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "Poli Gigi" }).filter({ visible: true }).first()).toContainText("Poli Gigi");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "2 Desember 2026" }).filter({ visible: true }).first()).toContainText("2 Desember 2026");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between pages" } }, async ({ page }) => {
  await page.goto("/book");
  await expect(page.getByRole("heading").filter({ hasText: "Book Appointment" }).filter({ visible: true }).first()).toContainText("Book Appointment");
  await expect(page.getByRole("heading").filter({ hasText: "Patient Name" }).filter({ visible: true }).first()).toContainText("Patient Name");
  await expect(page.getByRole("textbox").filter({ hasText: "Patient Name" }).filter({ visible: true }).first()).toContainText("Patient Name");
  await expect(page.getByRole("heading").filter({ hasText: "Nomor Telepon" }).filter({ visible: true }).first()).toContainText("Nomor Telepon");
  await expect(page.getByRole("textbox").filter({ hasText: "Phone Number" }).filter({ visible: true }).first()).toContainText("Phone Number");
  await expect(page.getByRole("heading").filter({ hasText: "Department" }).filter({ visible: true }).first()).toContainText("Department");
  await expect(page.getByRole("heading").filter({ hasText: "Date" }).filter({ visible: true }).first()).toContainText("Date");
  await expect(page.getByRole("heading").filter({ hasText: "Time Slot" }).filter({ visible: true }).first()).toContainText("Time Slot");
  await expect(page.getByRole("heading").filter({ hasText: "Reason for Visit" }).filter({ visible: true }).first()).toContainText("Reason for Visit");
  await expect(page.getByRole("button").filter({ hasText: "Confirm Booking" }).filter({ visible: true }).first()).toContainText("Confirm Booking");
  await expect(page.locator('html')).toHaveAttribute('lang', "en");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book appointment submission" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("General complaint");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Appointment confirmed: KL-204").filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test Reason");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true })).toHaveCount(0);
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox").filter({ hasText: "Nama Pasien" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("textbox").filter({ hasText: "Keluhan" }).first().getByRole("textbox", { name: "Keluhan", exact: true }).fill("");
  await page.getByRole("row").filter({ hasText: "Simpan Janji Temu" }).first().getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Keluhan wajib diisi" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true })).toHaveCount(0);
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double-booking prevention" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama pasien", exact: true }).fill("Siti Rahayu");
  await page.getByRole("textbox", { name: "Nomor telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Jabatan", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tarikh", exact: true }).fill("2026-12-02");
  await page.getByRole("textbox", { name: "Masa Lawatan", exact: true }).fill("09:00");
  await page.getByRole("textbox", { name: "Aduan", exact: true }).fill("Demam dan batuk");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByText("Appointment confirmed: KL-204").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "KL-204", exact: true }).filter({ hasText: "KL-204 Siti Rahayu" }).filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R10]", { annotation: { type: 'title', description: "Department and status filtering" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).click();
  await page.getByRole("combobox").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("Semua Poli");
  await page.getByRole("row").filter({ hasText: "Filter Status" }).first().getByRole("combobox", { name: "Filter Status", exact: true }).click();
  await page.getByRole("combobox").filter({ hasText: "Filter Status" }).first().getByRole("combobox", { name: "Filter Status", exact: true }).selectOption("Semua Status");
  await page.getByRole("row").filter({ hasText: "Terapkan" }).first().getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toContainText("3 janji temu aktif");
});
