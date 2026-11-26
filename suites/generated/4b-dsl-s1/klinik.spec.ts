import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T01 [R1]", { annotation: { type: 'title', description: "Verify default Indonesian list" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status").filter({ hasText: "3 janji temu aktif" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading").filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button").filter({ hasText: "Bahasa Melayu" }).first().getByRole("button").filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
});

test("T02 [R2]", { annotation: { type: 'title', description: "Verify language persistence" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button").filter({ hasText: "Bahasa Indonesia" }).first().getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button").filter({ hasText: "Bahasa Melayu" }).first().getByRole("button", { name: "Bahasa Melayu", exact: true }).click();
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Melayu", exact: true }).filter({ hasText: "Bahasa Melayu" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "English", exact: true }).filter({ hasText: "English" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Book Appointment", exact: true }).filter({ hasText: "Book Appointment" }).filter({ visible: true }).first()).toContainText("Book Appointment");
  await expect(page.getByRole("textbox", { name: "Patient Name", exact: true }).filter({ hasText: "Patient Name" }).filter({ visible: true }).first()).toContainText("Patient Name");
  await expect(page.getByRole("textbox", { name: "Phone Number", exact: true }).filter({ hasText: "Phone Number" }).filter({ visible: true }).first()).toContainText("Phone Number");
  await expect(page.getByRole("combobox", { name: "Department", exact: true }).filter({ hasText: "Department" }).filter({ visible: true }).first()).toContainText("Department");
  await expect(page.getByRole("combobox", { name: "Department", exact: true }).filter({ hasText: "General Practice" }).filter({ visible: true }).first()).toContainText("General Practice");
  await expect(page.getByRole("textbox", { name: "Date", exact: true }).filter({ hasText: "Date" }).filter({ visible: true }).first()).toContainText("Date");
});

test("T04 [R4]", { annotation: { type: 'title', description: "Verify navigation links" } }, async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Daftar Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Buat Janji Temu" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Buat Janji Temu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Appointments", exact: true }).filter({ hasText: "Appointments" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Appointments", exact: true }).click();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Book Appointment" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Book Appointment", exact: true }).click();
  await expect(page.getByRole("link", { name: "Appointments", exact: true }).filter({ hasText: "Appointments" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).filter({ hasText: "Bahasa Indonesia" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Bahasa Indonesia", exact: true }).click();
  await expect(page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).filter({ hasText: "Appointments" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Daftar Janji Temu", exact: true }).click();
  await expect(page.getByRole("link", { name: "Buat Janji Temu", exact: true }).filter({ hasText: "Book Appointment" }).filter({ visible: true }).first()).toBeVisible();
});

test("T05 [R5]", { annotation: { type: 'title', description: "Verify successful booking creation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("Test Patient");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("08123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-10");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Demam");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page).toHaveURL((u) => (u.pathname + u.search) === "/");
  await expect(page.getByRole("status").filter({ hasText: "Janji temu berhasil dibuat: KL-204" }).filter({ visible: true }).first()).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify name validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nama Pasien", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("combobox", { name: "Poli", exact: true }).selectOption("Poli Umum");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-03");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).selectOption("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test reason");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nama pasien wajib diisi" }).filter({ visible: true }).first()).toBeVisible();
});

test("T07 [R7]", { annotation: { type: 'title', description: "Verify phone number validation" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+62812345678");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nomor telepon harus berisi 8 sampai 15 angka" }).filter({ visible: true }).first()).toBeVisible();
});

test("T08 [R8]", { annotation: { type: 'title', description: "Verify date boundary validation" } }, async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+6281234567");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-11-20");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Tanggal kunjungan tidak boleh sebelum 25 November 2026" }).filter({ visible: true }).first()).toContainText("Tanggal kunjungan tidak boleh sebelum 25 November 2026");
  await page.goto("/book");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2028-01-15");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Invalid appointment date (November 25, 2026 - February 28, 2027)" }).filter({ visible: true }).first()).toContainText("Invalid appointment date (November 25, 2026 - February 28, 2027)");
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid appointment date (November 25, 2026 - February 28, 2027)" }).filter({ visible: true }).first()).toContainText("Invalid appointment date (November 25, 2026 - February 28, 2027)");
});

test("T09 [R9]", { annotation: { type: 'title', description: "Verify double-booking prevention" } }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Nomor Telepon", exact: true }).fill("+628123456789");
  await page.getByRole("textbox", { name: "Tanggal", exact: true }).fill("2026-12-02");
  await page.getByRole("combobox", { name: "Jam Kunjungan", exact: true }).fill("09:00");
  await page.getByRole("textbox", { name: "Keluhan", exact: true }).fill("Test reason");
  await page.getByRole("button", { name: "Simpan Janji Temu", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Slot waktu pada poli tersebut sudah terisi" }).filter({ visible: true }).first()).toContainText("Slot waktu pada poli tersebut sudah terisi");
});
