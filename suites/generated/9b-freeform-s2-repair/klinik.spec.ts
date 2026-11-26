import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default locale and seeded list" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByText('3 janji temu aktif')).toBeVisible();
  await expect(page.getByText('KL-201')).toBeVisible();
  await expect(page.getByText('Siti Rahayu')).toBeVisible();
  await expect(page.getByText('Poli Umum')).toBeVisible();
  await expect(page.getByText('2 Desember 2026')).toBeVisible();
  await expect(page.getByText('09:00')).toBeVisible();
  await expect(page.getByText('Demam dan batuk')).toBeVisible();
  await expect(page.getByText('Terjadwal')).toBeVisible();
  await expect(page.getByText('KL-202')).toBeVisible();
  await expect(page.getByText('Ahmad Faizal')).toBeVisible();
  await expect(page.getByText('Poli Gigi')).toBeVisible();
  await expect(page.getByText('5 Desember 2026')).toBeVisible();
  await expect(page.getByText('10:00')).toBeVisible();
  await expect(page.getByText('Pemeriksaan gigi rutin')).toBeVisible();
  await expect(page.getByText('KL-203')).toBeVisible();
  await expect(page.getByText('Mei Ling Tan')).toBeVisible();
  await expect(page.getByText('Poli Anak')).toBeVisible();
  await expect(page.getByText('10 Desember 2026')).toBeVisible();
  await expect(page.getByText('14:00')).toBeVisible();
  await expect(page.getByText('Imunisasi anak')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Batalkan' })).toHaveCount(3);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Appointments' })).toBeVisible();
  await expect(page.getByText('Appointments')).toBeVisible();
  await expect(page.getByRole('button', { name: 'English', exact: true })).toBeChecked();
  await expect(page.getByRole('link', { name: 'Appointments' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Book Appointment' })).toHaveAttribute('href', '/book');
  await expect(page.getByText('General Practice')).toBeVisible();
  await expect(page.getByText('Dental')).toBeVisible();
  await expect(page.getByText('Pediatrics')).toBeVisible();
  await expect(page.getByText('December 2, 2026')).toBeVisible();
  await expect(page.getByText('December 5, 2026')).toBeVisible();
  await expect(page.getByText('December 10, 2026')).toBeVisible();
  await expect(page.getByText('3 active appointments')).toBeVisible();
  await expect(page).toHaveURL('/');
  await page.getByRole('link', { name: 'Book Appointment' }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByText('Patient Name')).toBeVisible();
  await expect(page.getByText('Department')).toBeVisible();
  await expect(page.getByText('Phone Number')).toBeVisible();
  await expect(page.getByText('Date')).toBeVisible();
  await expect(page.getByText('Time Slot')).toBeVisible();
  await expect(page.getByText('Reason for Visit')).toBeVisible();
  await page.getByRole('link', { name: 'Appointments' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('General Practice')).toBeVisible();
  await expect(page.getByText('Dental')).toBeVisible();
  await expect(page.getByText('Pediatrics')).toBeVisible();
  await expect(page.getByText('December 2, 2026')).toBeVisible();
  await expect(page.getByText('December 5, 2026')).toBeVisible();
  await expect(page.getByText('December 10, 2026')).toBeVisible();
  await expect(page.getByText('3 active appointments')).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText('December 2, 2026')).toBeVisible();
  await expect(page.getByText('December 5, 2026')).toBeVisible();
  await expect(page.getByText('December 10, 2026')).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between home and book" } }, async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Buat Janji Temu' }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Buat Janji Temu');
  await expect(page.getByRole('heading', { level: 2 })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Simpan Janji Temu' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book valid appointment" } }, async ({ page }) => {
  await page.goto('/book');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Buat Janji Temu');
  await expect(page.getByRole('alert')).toBeHidden();
  await expect(page.getByLabel('Nama Pasien')).toBeVisible();
  await expect(page.getByLabel('Nomor Telepon')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Poli' })).toHaveValue('Poli Umum');
  await expect(page.getByRole('combobox', { name: 'Jam Kunjungan' })).toHaveValue('09:00');
  await expect(page.getByLabel('Keluhan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Simpan Janji Temu' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Simpan Janji Temu' })).toBeVisible();
  await page.getByLabel('Nama Pasien').fill('Ahmad');
  await page.getByLabel('Nomor Telepon').fill('+628123456789');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Gigi');
  await page.getByLabel('Tanggal').fill('2026-12-05');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('10:00');
  await page.getByLabel('Keluhan').fill('Rutin');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('alert')).toContainText('Appointment confirmed: KL-204');
  await expect(page.getByText('KL-204')).toBeVisible();
  await expect(page.getByText('Ahmad')).toBeVisible();
  await expect(page.getByText('Poli Gigi')).toBeVisible();
  await expect(page.getByText('2026-12-05')).toBeVisible();
  await expect(page.getByText('Rutin')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Scheduled');
  await expect(page.getByRole('status')).toContainText('Active');
  await expect(page.getByText('4 janji temu aktif')).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name required field validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('test');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('08123456789');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nomor Telepon').fill('1234567');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nama pasien wajib diisi');
  await page.getByLabel('Nama Pasien').fill('John Doe');
  await page.getByLabel('Keluhan').fill('Test');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Nomor telepon harus berisi 8 sampai 15 angka');
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Tanggal').fill('2026-11-24');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');
  await expect(page.getByLabel('Tanggal')).toHaveValue('2026-11-24');
});

test("T09 [R10]", { annotation: { type: 'title', description: "Department filtering" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await page.getByRole('combobox', { name: 'Filter Poli' }).selectOption('Poli Umum');
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(page.getByRole('cell', { name: 'Poli Umum' })).toHaveCount(1);
  await expect(page.getByRole('cell', { name: 'Poli Gigi' })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Poli Anak' })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'KL-202' })).toBeHidden();
  await expect(page.getByRole('cell', { name: 'KL-203' })).toBeHidden();
  await expect(page.getByRole('cell', { name: 'Siti Rahayu' })).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await expect(page.getByRole('row', { name: 'KL-201' })).toBeVisible();
  await page.getByRole('row', { name: 'KL-201' }).getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Konfirmasi Pembatalan');
});
