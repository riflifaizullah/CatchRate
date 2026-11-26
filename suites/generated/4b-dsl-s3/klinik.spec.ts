import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify default Indonesian list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Klinik Sejahtera — Antrean & Janji Temu", exact: true }).filter({ hasText: "<html lang=\"id\">" }).filter({ visible: true }).first()).toContainText("<html lang=\"id\">");
  await expect.poll(async () => {
    const all = await page.getByRole("row").filter({ visible: true }).allInnerTexts();
    const expected = ["KL-201", "KL-202", "KL-203"];
    let idx = -1;
    for (const needle of expected) {
      const next = all.findIndex((text, i) => i > idx && text.includes(needle));
      if (next === -1) return false;
      idx = next;
    }
    return true;
  }).toBe(true);
  await expect(page.getByRole("combobox", { name: "Filter Poli", exact: true }).filter({ hasText: "Semua Poli" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify language persistence" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").filter({ hasText: "Main" }).first().getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("navigation").filter({ hasText: "Language" }).first().getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu [pressed]" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Tempah Temu Janji", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nama Pesakit", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Jabatan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Masa Lawatan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Aduan", exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Sahkan Tempahan", exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("T03 [R3]", { annotation: { type: 'title', description: "Verify date formatting" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("2 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("5 Desember 2026").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("10 Desember 2026").filter({ visible: true }).first()).toBeVisible();
});

test("T04 [R4]", { annotation: { type: 'title', description: "Verify navigation links" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Senarai Temu Janji", exact: true }).filter({ hasText: "Senarai Temu Janji" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Tempah Temu Janji", exact: true }).filter({ hasText: "Tempah Temu Janji" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Verify booking creation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("John Doe");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("08123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-15");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("10:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Checkup rutin");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Janji temu berhasil dibuat: KL-204" }).filter({ visible: true }).first()).toContainText("Janji temu berhasil dibuat: KL-204");
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify name validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam");
  await page.getByRole("heading").filter({ hasText: "Buat Janji Temu" }).first().getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("alert").filter({ hasText: "Patient name is required" }).filter({ visible: true }).first()).toContainText("Patient name is required");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("textbox", { name: "Nama Pasien", exact: true })).toHaveValue("");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("+628123456789");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("combobox", { name: "Poli", exact: true })).toHaveValue("Poli Umum");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("textbox", { name: "Tanggal", exact: true })).toHaveValue("2026-12-03");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("combobox", { name: "Jam Kunjungan", exact: true })).toHaveValue("09:00");
  await expect(page.getByRole("row").filter({ hasText: "Keluhan wajib diisi" }).first().getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("Demam");
});

test("T07 [R7]", { annotation: { type: 'title', description: "Verify phone validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("123");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify date boundary validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test reason");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nomor Telepon", exact: true })).toHaveValue("+628123456789");
  await expect(page.getByRole("textbox", { name: "Tanggal", exact: true })).toHaveValue("2026-11-20");
  await expect(page.getByRole("textbox", { name: "Keluhan", exact: true })).toHaveValue("Test reason");
});

test("T09 [R9]", { annotation: { type: 'title', description: "Verify double-booking prevention" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-02");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam dan batuk");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Slot waktu pada poli tersebut sudah terisi" }).filter({ visible: true }).first()).toContainText("Slot waktu pada poli tersebut sudah terisi");
});

test("T10 [R10]", { annotation: { type: 'title', description: "Verify department filtering" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").filter({ hasText: "Filter Status" }).first().getByRole("button", { name: "Terapkan", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).click();
  await page.getByRole("region").filter({ hasText: "Filter Poli" }).first().getByRole("combobox", { name: "Filter Poli", exact: true }).selectOption("Poli Umum");
  await expect(page.getByRole("status").filter({ hasText: "1 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("table").filter({ hasText: "Daftar Janji Temu" }).first().getByRole("row")).toHaveCount(1);
});
