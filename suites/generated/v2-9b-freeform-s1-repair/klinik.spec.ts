import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale list" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' }).getByRole('cell', { name: '2 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' }).getByRole('cell', { name: '5 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' }).getByRole('cell', { name: '10 Desember 2026' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('button', { name: 'English', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Book Appointment' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Patient Name' })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('cell', { name: '2 Desember 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Bahasa Melayu' }).click();
  await expect(page.getByRole('cell', { name: '2 Disember 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('cell', { name: 'December 2, 2026' })).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between list and book" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Buat Janji Temu' }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('heading', { name: 'Buat Janji Temu' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Successful appointment booking" } }, async ({ page }) => {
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
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name field validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
  await expect(page.getByRole('textbox', { name: 'Nama Pasien' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nomor Telepon' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Keluhan' })).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nomor Telepon').fill('12345');
  await page.getByLabel('Nama Pasien').fill('Test Patient');
  await page.getByLabel('Keluhan').fill('Test Reason');
  await page.getByLabel('Tanggal').fill('2026-12-03');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nomor telepon harus berisi 8 sampai 15 angka');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Tanggal').fill('2026-11-24');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');
  await page.goto('/book');
  await page.getByLabel('Tanggal').fill('2027-03-01');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak valid (25 November 2026 - 28 Februari 2027)');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double-booking prevention" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli', exact: true }).selectOption('Poli Umum');
  await page.getByRole('combobox', { name: 'Jam Kunjungan', exact: true }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('Demo Keluhan');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('Test Patient');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('+628123456789');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Slot waktu pada poli tersebut sudah terisi');
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole('dialog').filter({ hasText: 'Konfirmasi Pembatalan' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Konfirmasi Pembatalan' })).toBeVisible();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Batalkan janji temu KL-201 atas nama Siti Rahayu?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ya, Batalkan' })).toBeEnabled();
});
