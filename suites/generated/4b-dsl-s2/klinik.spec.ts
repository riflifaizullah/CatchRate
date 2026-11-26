import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("cell").filter({ hasText: "KL-203" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher updates content and persists" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("button").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "Bahasa Melayu" }).first().getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button").filter({ hasText: "Bahasa Melayu" }).first().getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Dates render correctly in selected language" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "2 Desember 2026" }).filter({ visible: true }).first()).toContainText("2 Desember 2026");
  await page.getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "2 Disember 2026" }).filter({ visible: true }).first()).toContainText("2 Disember 2026");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "December 2, 2026" }).filter({ visible: true }).first()).toContainText("December 2, 2026");
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "2 Desember 2026" }).filter({ visible: true }).first()).toContainText("2 Desember 2026");
  await page.getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "2 Disember 2026" }).filter({ visible: true }).first()).toContainText("2 Disember 2026");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Tanggal", exact: true }).filter({ hasText: "December 2, 2026" }).filter({ visible: true }).first()).toContainText("December 2, 2026");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Top navigation links are localized" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Valid booking creates new ID and redirects" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+62812345678");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-10");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Checkup rutin");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Appointment confirmed: KL-204" }).filter({ visible: true }).first()).toContainText("Appointment confirmed: KL-204");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Empty name or reason triggers validation alert" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Invalid phone number fails validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("12345");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date outside valid range fails validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double booking same slot fails" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+62123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Gigi");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-05");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test reason");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This time slot is already booked for the selected department" }).filter({ visible: true }).first()).toContainText("This time slot is already booked for the selected department");
});

test("T10 [R10]", { annotation: { type: 'title', description: "Filtering by department and status updates rows" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("Poli Gigi");
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByRole("row")).toHaveCount(1);
});
