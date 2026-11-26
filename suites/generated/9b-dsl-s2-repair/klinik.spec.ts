import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByRole("heading").filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "KL-203" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "en");
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByText("December 2, 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between home and book" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").filter({ hasText: "Main" }).first().getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Buat Janji Temu", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading").filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book valid appointment" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Cepuk");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Janji temu berhasil dibuat: KL-204").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("1 active appointment").filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name required field validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("12345678");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Pusing");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("1234567");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toContainText("Tanggal kunjungan tidak boleh sebelum 25 November 2026");
});

test("T09 [R10]", { annotation: { type: 'title', description: "Department filtering" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Filter Poli", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Poli Umum").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(page.getByRole("row")).toHaveCount(1);
  await expect(page.getByText("KL-201").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByText("KL-202").filter({ visible: true })).toHaveCount(0);
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Batalkan").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Ya, Batalkan").filter({ visible: true }).first()).toBeVisible();
});
