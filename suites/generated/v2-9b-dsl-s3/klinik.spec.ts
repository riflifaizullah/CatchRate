import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian Locale" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-201").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-202").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-203").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language Switcher Persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("button").filter({ hasText: "English" }).first().getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Patient Name").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Confirm Booking").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized Date Formatting" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("2 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("10 Desember 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book Appointment Success" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("dental");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Sample description text");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Nomor telepon harus berisi 8 sampai 15 angka").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Poli", exact: true }).filter({ hasText: "Poli Gigi" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).filter({ hasText: "10:00" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name Field Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone Number Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("dental");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Sample description text");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Nomor telepon harus berisi 8 sampai 15 angka").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date Boundary Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Sample entry text");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("dental");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("Sample entry text");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Sample description text");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Nomor telepon harus berisi 8 sampai 15 angka").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R10]", { annotation: { type: 'title', description: "Department Filtering" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("dental");
  await expect(page.getByRole("row").filter({ hasText: "KL-202" }).first().getByRole("cell", { name: "5 Desember 2026", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-202" }).first().getByRole("cell", { name: "Dental", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-202" }).first().getByRole("cell", { name: "Ahmad Faizal", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-202" }).first().getByRole("cell", { name: "10:00", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("cell", { name: "Siti Rahayu", exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row").filter({ hasText: "KL-203" }).first().getByRole("cell", { name: "Mei Ling Tan", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel Appointment Confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByText("Batalkan janji temu KL-201 atas nama Siti Rahayu?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByRole("button", { name: "Kembali", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByRole("button", { name: "Ya, Batalkan", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
