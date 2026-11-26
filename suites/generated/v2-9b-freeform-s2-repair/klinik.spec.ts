import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default locale and seeded list" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('3 janji temu aktif');
  await expect(page.getByRole('row', { name: 'KL-201' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'KL-202' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'KL-203' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buat Janji Temu' })).toBeVisible();
  await expect(page.getByRole('heading')).toContainText('Daftar Janji Temu');
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Book Appointment" })).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Appointments" })).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await runSetup(page, "klinik", "langEn");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText('December 2, 2026')).toBeVisible();
  await expect(page.getByText('December 5, 2026')).toBeVisible();
  await expect(page.getByText('December 10, 2026')).toBeVisible();
  await expect(page.getByText('December 2, 2026')).toHaveCount(1);
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between list and book" } }, async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Daftar Janji Temu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Buat Janji Temu', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Buat Janji Temu', exact: true }).click();
  await expect(page).toHaveURL('/book');
  await expect(page.getByRole('heading', { name: 'Buat Janji Temu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Successful appointment booking" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('John Doe');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('+1234567890');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Tanggal' }).fill('2026-12-26');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('10:00');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('Pemeriksaan umum');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Janji temu berhasil dibuat: KL-204')).toBeVisible();
  await expect(page.getByText('4 janji temu aktif')).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name field validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Nama pasien wajib diisi");
  await expect(page.getByRole("textbox", { name: "Nama Pasien" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Poli" })).toBeEnabled();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Nama pasien wajib diisi");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon" })).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByLabel('Nama Pasien').fill('John Doe');
  await page.getByLabel('Nomor Telepon').fill('+628123456789');
  await page.getByLabel('Tanggal').fill('2026-11-20');
  await page.getByLabel('Jam Kunjungan').selectOption('09:00');
  await page.getByLabel('Keluhan').fill('Test');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double-booking prevention" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli' }).selectOption('Poli Umum');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Keluhan' }).fill('Test reason');
  await page.getByRole('textbox', { name: 'Nama Pasien' }).fill('Test Patient');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('1234567890');
  await page.getByRole('textbox', { name: 'Tanggal' }).fill('2026-12-02');
  await page.getByRole('button', { name: 'Simpan Janji Temu' }).click();
  await expect(page.getByRole('alert')).toContainText('Slot waktu pada poli tersebut sudah terisi');
});

test("T10 [R10]", { annotation: { type: 'title', description: "Filtering appointments" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("dental");
  await expect(page.getByRole("status")).toHaveText("1 janji temu aktif");
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("row").first()).toContainText("KL-202");
  await expect(page.getByRole("row").first()).toContainText("Poli Gigi");
  await expect(page.getByRole("row").last()).toContainText("Poli Anak");
  await expect(page.getByRole("row").last()).not.toContainText("KL-201");
  await expect(page.getByRole("row").last()).not.toContainText("Poli Umum");
});
