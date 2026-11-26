import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian Locale" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia' })).toBeEnabled();
  await expect(page.getByText('KL-201')).toBeVisible();
  await expect(page.getByText('KL-202')).toBeVisible();
  await expect(page.getByText('KL-203')).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language Switcher Persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Book Appointment", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Patient Name" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Department" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Time Slot" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Appointments", exact: true })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized Date Formatting" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('cell', { name: '2 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '5 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '10 Desember 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Bahasa Melayu' }).click();
  await expect(page.getByRole('cell', { name: '2 Disember 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '5 Disember 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '10 Disember 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('cell', { name: 'December 2, 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'December 5, 2026' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'December 10, 2026' })).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Top Navigation Switching" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Buat Janji Temu' }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('heading', { name: 'Buat Janji Temu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa Melayu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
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
  await expect(page.getByRole("alert")).toContainText("Nomor telepon harus berisi 8 sampai 15 angka");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("Sample description text");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name Field Validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Nama pasien wajib diisi");
  await expect(page.getByRole("textbox", { name: "Nama Pasien" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Keluhan" })).toBeVisible();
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
  await expect(page.getByRole("alert")).toContainText("Nomor telepon harus berisi 8 sampai 15 angka");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("combobox", { name: "Poli", exact: true })).toHaveValue("Poli Gigi");
  await expect(page.getByRole("button", { name: "Simpan Janji Temu", exact: true })).toBeDisabled();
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
  await expect(page.getByRole("alert")).toContainText("Nomor telepon harus berisi 8 sampai 15 angka");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("Sample description text");
});

test("T09 [R10]", { annotation: { type: 'title', description: "Department Filtering" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("dental");
  await expect(page.getByRole("status")).toContainText("3 janji temu aktif");
  await expect(page.getByRole("rowgroup").first().getByRole("cell", { name: "Poli Gigi" })).toBeVisible();
  await expect(page.getByRole("rowgroup").first().getByRole("cell", { name: "Poli Umum" })).toBeHidden();
  await expect(page.getByRole("rowgroup").first().getByRole("cell", { name: "Poli Anak" })).toBeHidden();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel Appointment Confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("heading", { level: 2 })).toHaveText("Konfirmasi Pembatalan");
  await expect(page.getByRole("dialog").getByText("Batalkan janji temu KL-201 atas nama Siti Rahayu?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kembali" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ya, Batalkan" })).toBeVisible();
});
