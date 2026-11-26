import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T03 [R3]", { annotation: { type: 'title', description: "Verify localized date formatting" } }, async ({ page }) => {
  await page.goto("/");
  const idDate = '2 Desember 2026';
  const msDate = '2 Disember 2026';
  const enDate = 'December 2, 2026';

  await expect(page.getByText(idDate)).toBeVisible();
  await page.getByRole('button', { name: 'Bahasa Melayu' }).click();
  await expect(page.getByText(msDate)).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText(enDate)).toBeVisible();
  await page.reload();
  await expect(page.getByText(idDate)).toBeVisible();
});

test("T06 [R6]", { annotation: { type: 'title', description: "Verify name validation" } }, async ({ page }) => {
  await page.goto('/book');

  const nameInput = page.getByLabel('Patient Name').first();
  const reasonInput = page.getByLabel('Reason for Visit').first();
  const submitButton = page.getByRole('button', { name: 'Confirm Booking' });
  const alert = page.getByRole('alert');

  await expect(alert).not.toBeVisible();

  await nameInput.fill('');
  await expect(alert).toContainText('Patient name is required');

  await reasonInput.fill('Test reason');
  await expect(alert).not.toContainText('Patient name is required');

  await expect(alert).toContainText('Patient name is required');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Verify phone number validation" } }, async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('combobox', { name: 'Poli' }).fill('Poli Umum');
  await page.getByRole('combobox', { name: 'Jam Kunjungan' }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Nomor Telepon' }).fill('123');
  await expect(page.getByRole('alert')).toHaveText('Nomor telepon harus berisi 8 sampai 15 angka');
});
