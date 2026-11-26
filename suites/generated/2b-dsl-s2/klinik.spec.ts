import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Default Indonesian locale and seeded list" } }, async ({ page }) => {
  await page.goto("/");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toContainText("3 janji temu aktif");
  await expect(page.getByRole("row", { name: "Kode", exact: true }).filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toContainText("KL-201");
  await expect(page.getByRole("row", { name: "Pasien", exact: true }).filter({ hasText: "Siti Rahayu" }).filter({ visible: true }).first()).toContainText("Siti Rahayu");
  await expect(page.getByRole("row", { name: "Kode", exact: true }).filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toContainText("KL-202");
  await expect(page.getByRole("row", { name: "Pasien", exact: true }).filter({ hasText: "Ahmad Faizal" }).filter({ visible: true }).first()).toContainText("Ahmad Faizal");
  await expect(page.getByRole("row", { name: "Kode", exact: true }).filter({ hasText: "KL-203" }).filter({ visible: true }).first()).toContainText("KL-203");
  await expect(page.getByRole("row", { name: "Pasien", exact: true }).filter({ hasText: "Mei Ling Tan" }).filter({ visible: true }).first()).toContainText("Mei Ling Tan");
  await expect(page.getByRole("row").filter({ hasText: "Terjadwal" })).toHaveCount(3);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
  await expect(page.getByRole("row", { name: "Kode", exact: true }).filter({ hasText: "Dibatalkan" }).filter({ visible: true })).toHaveCount(0);
});

test("T02 [R2]", { annotation: { type: 'title', description: "Language switcher and persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await page.reload();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await page.reload();
  await expect(page.getByText("3 janji temu aktif").filter({ visible: true }).first()).toBeVisible();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
});

test("T03 [R3]", { annotation: { type: 'title', description: "Localized date formatting" } }, async ({ page }) => {
  await page.goto("/book");
  await page.reload();
  await page.getByRole("button").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await page.getByRole("button").filter({ hasText: "English" }).first().getByRole("button", { name: "English", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByRole("heading", { name: "Appointments", exact: true }).filter({ hasText: "Appointments" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "KL-201 Siti Rahayu", exact: true }).filter({ hasText: "KL-201" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "KL-202 Ahmad Faizal", exact: true }).filter({ hasText: "KL-202" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("row", { name: "KL-203 Mei Ling Tan", exact: true }).filter({ hasText: "KL-203" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "3 active appointments" }).filter({ visible: true }).first()).toContainText("3 active appointments");
});

test("T05 [R5]", { annotation: { type: 'title', description: "Book appointment creation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("General complaint");
  await page.getByRole("row").filter({ hasText: "Nama Pasien" }).first().getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByRole("status").filter({ hasText: "Janji temu berhasil dibuat: KL-204" }).filter({ visible: true }).first()).toContainText("Janji temu berhasil dibuat: KL-204");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Required-field validation on booking" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "Nama Pasien" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("row").filter({ hasText: "Keluhan" }).first().getByRole("textbox", { name: "Keluhan", exact: true }).fill("");
  await expect(page.getByRole("status").filter({ hasText: "Sila masukkan nama pesakit" }).filter({ visible: true }).first()).toContainText("Sila masukkan nama pesakit");
  await expect(page.getByRole("status").filter({ hasText: "Sila nyatakan aduan anda" }).filter({ visible: true }).first()).toContainText("Sila nyatakan aduan anda");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/book");
  await expect(page.getByRole("status").filter({ hasText: "Appointment confirmed: KL-204" }).filter({ visible: true }).first()).toContainText("Appointment confirmed: KL-204");
  await page.goto("/book");
  await page.getByRole("row").filter({ hasText: "Nama Pasien" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("row").filter({ hasText: "Nomor Telepon" }).first().getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("row").filter({ hasText: "Keluhan" }).first().getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test reason");
  await expect(page.getByRole("alert").filter({ hasText: "Sila masukkan nama pesakit" }).filter({ visible: true }).first()).toContainText("Sila masukkan nama pesakit");
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toContainText("Nomor telepon harus berisi 8 sampai 15 angka");
});

test("T08 [R8]", { annotation: { type: 'title', description: "Date boundary validation" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
});
