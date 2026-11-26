import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian Locale" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 janji temu aktif');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'KL-201 Siti Rahayu' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'KL-202 Ahmad Faizal' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'KL-203 Mei Ling Tan' })).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language Switcher Persistence" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('link', { name: 'Appointments' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Book Appointment' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa Melayu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
  await expect(page.getByText('Daftar Janji Temu')).toBeVisible();
  await expect(page.getByText('Poli Umum')).toBeVisible();
  await expect(page.getByText('Terjadwal')).toBeVisible();
  await expect(page.getByText('3 janji temu aktif')).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Appointments' })).toHaveText('Appointments');
  await expect(page.getByRole('link', { name: 'Book Appointment' })).toHaveText('Book Appointment');
  await expect(page.getByText('Appointments')).toBeVisible();
  await expect(page.getByText('General Practice')).toBeVisible();
  await expect(page.getByText('Scheduled')).toBeVisible();
  await expect(page.getByText('1 active appointment')).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Appointments' })).toHaveText('Appointments');
  await expect(page.getByRole('link', { name: 'Book Appointment' })).toHaveText('Book Appointment');
  await expect(page.getByText('General Practice')).toBeVisible();
  await expect(page.getByText('Scheduled')).toBeVisible();
  await expect(page.getByText('1 active appointment')).toBeVisible();
  await page.goto('/book');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Appointments')).toBeVisible();
  await expect(page.getByText('Book Appointment')).toBeVisible();
  await expect(page.getByText('Patient Name')).toBeVisible();
  await expect(page.getByText('Department')).toBeVisible();
  await expect(page.getByText('Phone Number')).toBeVisible();
  await expect(page.getByText('Date')).toBeVisible();
  await expect(page.getByText('Time Slot')).toBeVisible();
  await expect(page.getByText('Reason for Visit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm Booking' })).toBeVisible();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Appointments' })).toHaveText('Appointments');
  await expect(page.getByRole('link', { name: 'Book Appointment' })).toHaveText('Book Appointment');
  await expect(page.getByText('General Practice')).toBeVisible();
  await expect(page.getByText('Scheduled')).toBeVisible();
  await expect(page.getByText('1 active appointment')).toBeVisible();
  await expect(page.getByText('December 2, 2026')).toBeVisible();
  await expect(page.getByText('December 5, 2026')).toBeVisible();
  await expect(page.getByText('December 10, 2026')).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized Date Formatting" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByText('2 Desember 2026')).toBeVisible();
  await expect(page.getByText('5 Desember 2026')).toBeVisible();
  await expect(page.getByText('10 Desember 2026')).toBeVisible();
  await expect(page.getByText('3 janji temu aktif')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation Between Views" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Buat Janji Temu' }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Buat Janji Temu');
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia' })).toBeEnabled();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Valid Booking Confirmation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('Budi Santoso');
  await page.getByLabel('Nomor Telepon').fill('+628123456789');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByLabel('Tanggal').fill('2026-12-05');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('10:00');
  await page.getByLabel('Keluhan').fill('Pemeriksaan umum');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Janji temu berhasil dibuat: KL-204')).toBeVisible();
  await expect(page.getByText('4 janji temu aktif')).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name Field Validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone Number Validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nomor Telepon').fill('123456');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nomor telepon harus berisi 8 sampai 15 angka');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date Boundary Validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('Test');
  await page.getByLabel('Nomor Telepon').fill('08123456789');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Tanggal' }).fill('2025-01-01');
  await page.getByLabel('Keluhan').fill('Pain');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel Appointment Confirmation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('3 janji temu aktif');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'KL-201' }).getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByRole('dialog', { name: 'Konfirmasi Pembatalan' })).toBeVisible();
});
