import { expect } from '@playwright/test';
import { test, runSetup } from '../../_shared/fixture.ts';
test("T06 [R6]", { annotation: { type: 'title', description: "Required-field validation" } }, async ({ page }) => {
  await page.goto('/book', { waitUntil: 'networkidle' });

  const nameInput = page.getByRole('textbox', { name: 'Nama Pasien' });
  const reasonInput = page.getByRole('textbox', { name: 'Keluhan' });
  const submitBtn = page.getByRole('button', { name: 'Simpan Janji Temu' });

  await nameInput.fill('');
  await reasonInput.fill('');

  await submitBtn.click();

  await expect(page.getByRole('alert')).toHaveText('Nama pasien wajib diisi');
  await expect(page.getByRole('alert')).toHaveText('Keluhan wajib diisi');
});

test("T07 [R7]", { annotation: { type: 'title', description: "Phone number validation" } }, async ({ page }) => {
  await page.goto('/book', { waitUntil: 'networkidle' });

  const phoneText = page.locator('text:Nomor Telepon');
  await phoneText.fill('+628123456789');

  await expect(page.getByRole('alert')).toHaveText('Nomor telepon harus berisi 8 sampai 15 angka');
});
