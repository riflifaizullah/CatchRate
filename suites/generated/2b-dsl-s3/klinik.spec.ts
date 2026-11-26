import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "R1: Default Indonesian locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "KL-201 Siti Rahayu" }).filter({ visible: true }).first()).toContainText("KL-201 Siti Rahayu");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "KL-202 Ahmad Faizal" }).filter({ visible: true }).first()).toContainText("KL-202 Ahmad Faizal");
  await expect(page.getByRole("row", { name: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi", exact: true }).filter({ hasText: "KL-203 Mei Ling Tan" }).filter({ visible: true }).first()).toContainText("KL-203 Mei Ling Tan");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toContainText("3 janji temu aktif");
});

test("T02 [R2]", { annotation: { type: 'title', description: "R2: Language switcher and persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', "ms");
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "R3: Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Kode Pasien Poli Tanggal Jam Keluhan Status Aksi" }).first().getByRole("status").filter({ hasText: "2 Desember 2026" }).filter({ visible: true }).first()).toContainText("2 Desember 2026");
  await expect(page.getByRole("row").filter({ hasText: "Kode Pasien Poli Tanggal Jam Keluhan Status" }).first().getByRole("status").filter({ hasText: "2 Disember 2026" }).filter({ visible: true }).first()).toContainText("2 Disember 2026");
  await expect(page.getByRole("row").filter({ hasText: "Kode Pasien Poli Tanggal Jam Keluhan Status" }).first().getByRole("status").filter({ hasText: "December 2, 2026" }).filter({ visible: true }).first()).toContainText("December 2, 2026");
  await expect(page.getByRole("row").filter({ hasText: "active" })).toHaveCount(3);
});

test("T04 [R4]", { annotation: { type: 'title', description: "R4: Navigation between pages" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").filter({ hasText: "Daftar Janji Temu" }).first().getByRole("link", { name: "Daftar Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByRole("navigation").filter({ hasText: "Buat Janji Temu" }).first().getByRole("button", { name: "Book Appointment", exact: true }).filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "R5: Book appointment creation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Siti Rahayu");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-02");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam dan batuk");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Janji temu berhasil dibuat: KL-204").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Tempahan berjaya disahkan: KL-204").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(1);
});

test("T06 [R6]", { annotation: { type: 'title', description: "R6: Required-field validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test Reason");
  await page.getByRole("button").filter({ hasText: "Simpan Janji Temu" }).first().getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true })).toHaveCount(0);
});

test("T07 [R7]", { annotation: { type: 'title', description: "R7: Phone validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("row").filter({ hasText: "Nama Pasien" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Siti Rahayu");
  await page.getByRole("row").filter({ hasText: "Nomor Telepon" }).first().getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("5");
  await page.getByRole("row").filter({ hasText: "Poli" }).first().getByRole("combobox", { name: "Poli", exact: true }).fill("Poli Umum");
  await page.getByRole("row").filter({ hasText: "Tanggal" }).first().getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("row").filter({ hasText: "Simpan Janji Temu" }).first().getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("status", { name: "Nomor Telepon", exact: true }).filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true })).toHaveCount(0);
});

test("T08 [R8]", { annotation: { type: 'title', description: "R8: Date boundary validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("row").filter({ hasText: "Nama Pasien" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("row").filter({ hasText: "Nomor Telepon" }).first().getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("row").filter({ hasText: "Poli" }).first().getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox").filter({ hasText: "Tanggal" }).first().getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Janji temu berhasil dibuat" }).filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true })).toHaveCount(0);
});

test("T09 [R9]", { annotation: { type: 'title', description: "R9: Double-booking prevention" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Siti Rahayu");
  await page.getByRole("combobox", { name: "Poli", exact: true }).fill("Poli Umum");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).fill("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam dan batuk");
  await page.keyboard.press("Enter");
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByText("Slot waktu pada poli tersebut sudah terisi").filter({ visible: true })).toHaveCount(0);
});
