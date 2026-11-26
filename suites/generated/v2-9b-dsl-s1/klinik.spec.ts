import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('html')).toHaveAttribute('lang', "id");
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-201").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-202").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("KL-203").filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher persistence" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByText("Appointments").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Book Appointment").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Patient Name").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("General Practice").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Confirm Booking").filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("2 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("10 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByText("2 Disember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Disember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("10 Disember 2026").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.getByText("December 2, 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("December 5, 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("December 10, 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Navigation between list and book" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Ya, Batalkan", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.getByText("2 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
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
  await expect(page.getByText("Nomor telepon harus berisi 8 sampai 15 angka").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toContainText("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).filter({ hasText: "Sample entry text" }).filter({ visible: true }).first()).toContainText("Sample entry text");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true }).filter({ hasText: "Sample description text" }).filter({ visible: true }).first()).toContainText("Sample description text");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Name field validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Nama pasien wajib diisi").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("12345");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("region", { name: "Filter Department", exact: true }).filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Poli", exact: true }).fill("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-24");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sahkan Tempahan", exact: true }).filter({ hasText: "Simpan Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sahkan Tempahan", exact: true }).filter({ hasText: "Simpan Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Tanggal kunjungan tidak boleh sebelum 25 November 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Tanggal", exact: true }).filter({ hasText: "2026-11-24" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true }).filter({ hasText: "Test" }).filter({ visible: true }).first()).toBeVisible();
});

test("T09 [R9]", { annotation: { type: 'title', description: "Double-booking prevention" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("combobox", { name: "Poli", exact: true }).fill("Poli Umum");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).fill("09:00");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-02");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByText("Slot waktu pada poli tersebut sudah terisi").filter({ visible: true }).first()).toBeVisible();
});

test("T10 [R11]", { annotation: { type: 'title', description: "Cancel appointment confirmation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("row").filter({ hasText: "KL-201" }).first().getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByRole("dialog", { name: "Konfirmasi Pembatalan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("dialog").filter({ hasText: "Konfirmasi Pembatalan" }).first().getByText("Batalkan janji temu KL-201 atas nama Siti Rahayu?").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Kembali", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Ya, Batalkan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Batalkan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Batalkan", exact: true }).filter({ visible: true }).first()).toBeVisible();
});
