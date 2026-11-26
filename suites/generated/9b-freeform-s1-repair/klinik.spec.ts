import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale check" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('2 Disember 2026');
  await expect(page.getByRole('status')).toContainText('5 Disember 2026');
  await expect(page.getByRole('status')).toContainText('10 Disember 2026');
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate between pages" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Buat Janji Temu' }).click();
  await expect(page).toHaveURL('/book');
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book new appointment" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('John Doe');
  await page.getByLabel('Nomor Telepon').fill('+628123456789');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByLabel('Tanggal').fill('2026-12-03');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('09:00');
  await page.getByLabel('Keluhan').fill('Flu ringan');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Janji temu berhasil dibuat: KL-204')).toBeVisible();
  await expect(page.getByText('4 janji temu aktif')).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Validate empty name field" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('');
  await page.getByLabel('Nomor Telepon').fill('08123456789');
  await page.getByLabel('Poli').selectOption('Poli Umum');
  await page.getByLabel('Tanggal').fill('2026-12-03');
  await page.getByLabel('Jam Kunjungan').selectOption('09:00');
  await page.getByLabel('Keluhan').fill('Pusing');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Validate phone number length" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('Test');
  await page.getByLabel('Nomor Telepon').fill('12345');
  await page.getByLabel('Poli').selectOption('Poli Umum');
  await page.getByLabel('Tanggal').fill('2026-12-03');
  await page.getByLabel('Jam Kunjungan').selectOption('09:00');
  await page.getByLabel('Keluhan').fill('Pemeriksaan');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Nomor telepon harus berisi 8 sampai 15 angka');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate date boundary" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Tanggal').fill('2026-10-20');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');
});

test("T09 [R10]", { annotation: { type: 'title', description: "Filter appointments by department" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Filter Poli' }).selectOption('Poli Umum');
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(page.getByRole('status')).toContainText('1 janji temu aktif');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' })).toBeHidden();
  await expect(page.getByText('Tidak ada janji temu yang cocok')).toBeHidden();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('row', { name: 'KL-201' }).getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Konfirmasi Pembatalan');
});
