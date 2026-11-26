import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale check" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByText("KL-201").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-202").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-203").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Switch to English locale" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await page.getByRole("button").filter({ hasText: "English" }).first().getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', "en");
  await expect(page.getByRole("heading", { name: "heading", exact: true }).filter({ hasText: "Appointments" }).filter({ visible: true }).first()).toContainText("Appointments");
  await expect(page.getByRole("cell", { name: "cell", exact: true }).filter({ hasText: "General Practice" }).filter({ visible: true }).first()).toContainText("General Practice");
  await expect(page.getByRole("status", { name: "status", exact: true }).filter({ hasText: "1 active appointment" }).filter({ visible: true }).first()).toContainText("1 active appointment");
  await expect(page.getByRole("cell", { name: "cell", exact: true }).filter({ hasText: "December 2, 2026" }).filter({ visible: true }).first()).toContainText("December 2, 2026");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("cell").filter({ hasText: "2 Disember 2026" }).filter({ visible: true }).first()).toContainText("2 Disember 2026");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigate between pages" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book new appointment" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Ahmad Test");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-05");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Pemeriksaan gigi");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByText("Janji temu berhasil dibuat: KL-204").filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Validate empty name field" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true }).first()).toContainText("Nama pasien wajib diisi");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Validate phone number length" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Validate date boundary" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toContainText("Tanggal kunjungan tidak boleh sebelum 25 November 2026");
});

test("T09 [R10]", { annotation: { type: 'title', description: "Filter appointments by department" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByRole("row")).toHaveCount(1);
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByText("Poli Umum").filter({ visible: true }).first()).toBeVisible();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByText("Poli Gigi").filter({ visible: true })).toHaveCount(0);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByText("Poli Anak").filter({ visible: true })).toHaveCount(0);
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
