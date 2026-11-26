import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify default Indonesian list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL('/');
  await expect(page).toHaveAttribute('html', { lang: 'id' });
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('3 janji temu aktif');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' }).getByRole('cell', { name: '2 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' }).getByRole('cell', { name: '5 Desember 2026' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' }).getByRole('cell', { name: '10 Desember 2026' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Verify booking creation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByRole('status')).not.toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Poli Umum' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nama Pasien' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nomor Telepon' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Poli Umum' })).toHaveValue('Poli Umum');
  const nameInput = page.getByRole('textbox', { name: 'Nama Pasien' });
  const phoneInput = page.getByRole('textbox', { name: 'Nomor Telepon' });
  const dateInput = page.getByRole('textbox', { name: 'Tanggal' });
  const timeInput = page.getByRole('combobox', { name: 'Jam Kunjungan' });
  const reasonInput = page.getByRole('textbox', { name: 'Keluhan' });
  const submitBtn = page.getByRole('button', { name: 'Simpan Janji Temu' });
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByRole('status')).not.toBeVisible();
  await expect(page.getByRole('status', { name: 'Terjadwal' })).not.toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-202' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-203' })).toBeVisible();
  await expect(page.getByRole('status', { name: '3 janji temu aktif' })).toBeVisible();
  await nameInput.fill('Test Patient');
  await phoneInput.fill('+628123456789');
  await dateInput.fill('2026-12-04');
  await timeInput.selectOption('09:00');
  await reasonInput.fill('Test reason');
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByRole('status')).not.toBeVisible();
  await submitBtn.click();
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByRole('status')).not.toBeVisible();
  await expect(page.getByRole('status', { name: 'Terjadwal' })).not.toBeVisible();
  await expect(page.getByRole('status', { name: 'Janji temu berhasil dibuat: KL-204' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-204' })).toBeVisible();
  await expect(page.getByRole('status', { name: '4 janji temu aktif' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('status')).not.toBeVisible();
  await expect(page.getByRole('status', { name: 'Terjadwal' })).not.toBeVisible();
  await expect(page.getByRole('status', { name: '4 janji temu aktif' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-204' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-202' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-203' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-204' })).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify name validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Tanggal' }).fill('2026-12-03');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('Test reason');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Verify phone validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('12345');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nomor telepon harus berisi 8 sampai 15 angka');
  await expect(page.getByRole('textbox', { name: 'Nomor Telepon' })).toHaveValue('12345');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify date boundary validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli Umum', exact: true }).fill('2026-11-24');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert', { name: 'Tanggal kunjungan tidak boleh sebelum 25 November 2026' })).toBeVisible();
  await expect(page.getByText('2026-11-24')).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Verify double-booking prevention" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('Test Patient');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Tanggal' }).fill('2026-12-02');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('Test Keluhan');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Slot waktu pada poli tersebut sudah terisi');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify department filtering" } }, async ({ page }) => {
  await page.goto('/');
  const generalFilter = page.getByRole('combobox', { name: 'Filter Poli' });
  await generalFilter.selectOption('Poli Umum');
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'KL-203' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Tidak ada janji temu yang cocok' })).toBeVisible();
});
