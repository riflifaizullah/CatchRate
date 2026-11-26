import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian Locale" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByText("Daftar Janji Temu").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-201").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Siti Rahayu").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Poli Umum").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-202").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Ahmad Faizal").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Poli Gigi").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-203").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Mei Ling Tan").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Poli Anak").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language Switcher Persistence" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "en");
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("General Practice").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Dental").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Pediatrics").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("1 active appointment").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized Date Formatting" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("2 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("10 Desember 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation Between Views" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByText("Buat Janji Temu").filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Valid Booking Confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Budi Santoso");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-25");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByRole("alert").filter({ hasText: "Janji temu berhasil dibuat: KL-204" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(4);
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name Field Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true }).first()).toContainText("Nama pasien wajib diisi");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone Number Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date Boundary Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2025-01-01");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Pusing");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toContainText("Tanggal kunjungan tidak boleh sebelum 25 November 2026");
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel Appointment Confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button").filter({ hasText: "Batalkan" })).toHaveCount(3);
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
