import { expect, test } from '../_shared/fixture.ts';

test('R1/R3/R12 default Indonesian locale, chronological seeded rows, dates, and counter', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('button', { name: 'Bahasa Indonesia', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Bahasa Melayu', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('3 janji temu aktif')).toBeVisible();

  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('KL-201');
  await expect(rows.nth(0)).toContainText('Poli Umum');
  await expect(rows.nth(0)).toContainText('2 Desember 2026');
  await expect(rows.nth(0)).toContainText('Terjadwal');
  await expect(rows.nth(1)).toContainText('KL-202');
  await expect(rows.nth(1)).toContainText('Poli Gigi');
  await expect(rows.nth(1)).toContainText('5 Desember 2026');
  await expect(rows.nth(2)).toContainText('KL-203');
  await expect(rows.nth(2)).toContainText('Poli Anak');
  await expect(rows.nth(2)).toContainText('10 Desember 2026');
});

test('R2/R3/R4 switch to Malay updates lang, labels, dates, and persists across navigation and reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('button', { name: 'Bahasa Melayu', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Senarai Temu Janji', exact: true })).toBeVisible();
  await expect(page.getByText('3 temu janji aktif')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('Perubatan Am');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('2 Disember 2026');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('Dijadualkan');
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toContainText('Pergigian');

  await page.getByRole('link', { name: 'Tempah Temu Janji', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/book');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('textbox', { name: 'Nama Pesakit', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Jabatan', exact: true })).toBeVisible();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('heading', { name: 'Tempah Temu Janji', exact: true })).toBeVisible();
});

test('R2/R3/R4 switch to English updates lang, labels, dates, and persists', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'English', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('3 active appointments')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('General Practice');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('December 2, 2026');
  await expect(page.getByRole('row').filter({ hasText: 'KL-201' })).toContainText('Scheduled');

  await page.getByRole('link', { name: 'Book Appointment', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/book');
  await expect(page.getByRole('textbox', { name: 'Patient Name', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Appointments', exact: true }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('R5 book valid appointment assigns KL-204, sorts chronologically, shows banner, and persists', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien', exact: true }).fill('Rina Putri');
  await page.getByRole('textbox', { name: 'Nomor Telepon', exact: true }).fill('+62811223344');
  await page.getByRole('combobox', { name: 'Poli', exact: true }).selectOption('Poli Gigi');
  await page.getByRole('textbox', { name: 'Tanggal', exact: true }).fill('2026-12-01');
  await page.getByRole('combobox', { name: 'Jam Kunjungan', exact: true }).selectOption('11:00');
  await page.getByRole('textbox', { name: 'Keluhan', exact: true }).fill('Sakit gigi geraham');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/');
  await expect(page.getByText('Janji temu berhasil dibuat: KL-204')).toBeVisible();
  await expect(page.getByText('4 janji temu aktif')).toBeVisible();
  await expect(page.locator('tbody tr').first()).toContainText('KL-204');
  await expect(page.locator('tbody tr').first()).toContainText('1 Desember 2026');

  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(4);
  await expect(page.locator('tbody tr').first()).toContainText('KL-204');
});

test('R6 required-field validation messages across ID, MS, and EN preserve inputs', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nomor Telepon', exact: true }).fill('+62812345678');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Nama pasien wajib diisi');
  await expect(page.getByRole('textbox', { name: 'Nomor Telepon', exact: true })).toHaveValue('+62812345678');

  await page.getByRole('textbox', { name: 'Nama Pasien', exact: true }).fill('Budi Santoso');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Keluhan wajib diisi');
  await expect(page.getByRole('textbox', { name: 'Nama Pasien', exact: true })).toHaveValue('Budi Santoso');

  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await page.getByRole('button', { name: 'Sahkan Tempahan', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Sila masukkan nama pesakit');
  await page.getByRole('textbox', { name: 'Nama Pesakit', exact: true }).fill('Farah');
  await page.getByRole('textbox', { name: 'Nombor Telefon', exact: true }).fill('0123456789');
  await page.getByRole('button', { name: 'Sahkan Tempahan', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Sila nyatakan aduan anda');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Patient name is required');
  await page.getByRole('textbox', { name: 'Patient Name', exact: true }).fill('Alex');
  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Reason for visit is required');
});

test('R7 phone number validation boundaries across ID, MS, and EN', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien', exact: true }).fill('Dina');
  await page.getByRole('textbox', { name: 'Keluhan', exact: true }).fill('Checkup');

  await page.getByRole('textbox', { name: 'Nomor Telepon', exact: true }).fill('1234567');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Nomor telepon harus berisi 8 sampai 15 angka');

  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nama Pesakit', exact: true }).fill('Dina');
  await page.getByRole('textbox', { name: 'Nombor Telefon', exact: true }).fill('1234567890123456');
  await page.getByRole('textbox', { name: 'Aduan', exact: true }).fill('Checkup');
  await page.getByRole('button', { name: 'Sahkan Tempahan', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Nombor telefon mesti mengandungi 8 hingga 15 digit');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('textbox', { name: 'Patient Name', exact: true }).fill('Dina');
  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('0812-3456-789');
  await page.getByRole('textbox', { name: 'Reason for Visit', exact: true }).fill('Checkup');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Phone number must be 8 to 15 digits');

  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/');
  await expect(page.getByText('Appointment confirmed: KL-204')).toBeVisible();
});

test('R8 date boundary validation (past, too far, invalid calendar date, valid bounds)', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien', exact: true }).fill('Tono');
  await page.getByRole('textbox', { name: 'Nomor Telepon', exact: true }).fill('0812345678');
  await page.getByRole('textbox', { name: 'Tanggal', exact: true }).fill('2026-11-24');
  await page.getByRole('textbox', { name: 'Keluhan', exact: true }).fill('Batuk');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tanggal kunjungan tidak boleh sebelum 25 November 2026');

  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nama Pesakit', exact: true }).fill('Tono');
  await page.getByRole('textbox', { name: 'Nombor Telefon', exact: true }).fill('0812345678');
  await page.getByRole('textbox', { name: 'Tarikh', exact: true }).fill('2026-11-24');
  await page.getByRole('textbox', { name: 'Aduan', exact: true }).fill('Batuk');
  await page.getByRole('button', { name: 'Sahkan Tempahan', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tarikh lawatan tidak boleh sebelum 25 November 2026');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('textbox', { name: 'Patient Name', exact: true }).fill('Tono');
  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('0812345678');
  await page.getByRole('textbox', { name: 'Date', exact: true }).fill('2027-02-29');
  await page.getByRole('textbox', { name: 'Reason for Visit', exact: true }).fill('Cough');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid appointment date (November 25, 2026 - February 28, 2027)');

  await page.getByRole('textbox', { name: 'Date', exact: true }).fill('2026-11-25');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/');
  await expect(page.getByRole('row').filter({ hasText: 'KL-204' })).toContainText('November 25, 2026');
});

test('R9 double-booking prevention in all locales and allowing different department', async ({ page }) => {
  await page.goto('/book');
  await page.getByRole('textbox', { name: 'Nama Pasien', exact: true }).fill('Andi');
  await page.getByRole('textbox', { name: 'Nomor Telepon', exact: true }).fill('+62812345678');
  await page.getByRole('combobox', { name: 'Poli', exact: true }).selectOption('Poli Umum');
  await page.getByRole('textbox', { name: 'Tanggal', exact: true }).fill('2026-12-02');
  await page.getByRole('combobox', { name: 'Jam Kunjungan', exact: true }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Keluhan', exact: true }).fill('Pusing');
  await page.getByRole('button', { name: 'Simpan Janji Temu', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Slot waktu pada poli tersebut sudah terisi');

  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nama Pesakit', exact: true }).fill('Andi');
  await page.getByRole('textbox', { name: 'Nombor Telefon', exact: true }).fill('+62812345678');
  await page.getByRole('combobox', { name: 'Jabatan', exact: true }).selectOption('Perubatan Am');
  await page.getByRole('textbox', { name: 'Tarikh', exact: true }).fill('2026-12-02');
  await page.getByRole('combobox', { name: 'Masa Lawatan', exact: true }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Aduan', exact: true }).fill('Pening');
  await page.getByRole('button', { name: 'Sahkan Tempahan', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Slot masa bagi jabatan tersebut telah ditempah');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('textbox', { name: 'Patient Name', exact: true }).fill('Andi');
  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('+62812345678');
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption('General Practice');
  await page.getByRole('textbox', { name: 'Date', exact: true }).fill('2026-12-02');
  await page.getByRole('combobox', { name: 'Time Slot', exact: true }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Reason for Visit', exact: true }).fill('Headache');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('This time slot is already booked for the selected department');

  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption('Dental');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/');
  await expect(page.getByText('Appointment confirmed: KL-204')).toBeVisible();
});

test('R10 department and status filtering with localized empty states', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Filter Poli', exact: true }).selectOption('Poli Gigi');
  await page.getByRole('button', { name: 'Terapkan', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'KL-202' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Filter Status', exact: true }).selectOption('Dibatalkan');
  await page.getByRole('button', { name: 'Terapkan', exact: true }).click();
  await expect(page.getByText('Tidak ada janji temu yang cocok')).toBeVisible();

  await page.getByRole('button', { name: 'Bahasa Melayu', exact: true }).click();
  await expect(page.getByText('Tiada temu janji yang sepadan')).toBeVisible();

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByText('No matching appointments')).toBeVisible();
});

test('R9/R11/R12 cancel confirmation dialog, singular counter, freed slot rebooking, and escaping', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English', exact: true }).click();

  const row201 = page.getByRole('row').filter({ hasText: 'KL-201' });
  await row201.getByRole('button', { name: 'Cancel', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Confirm Cancellation', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');

  await dialog.getByRole('button', { name: 'Keep', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row201).toContainText('Scheduled');

  await row201.getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog.getByRole('button', { name: 'Yes, Cancel', exact: true }).click();
  await expect(row201).toContainText('Cancelled');
  await expect(row201.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  await expect(page.getByText('2 active appointments')).toBeVisible();

  const row202 = page.getByRole('row').filter({ hasText: 'KL-202' });
  await row202.getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog.getByRole('button', { name: 'Yes, Cancel', exact: true }).click();
  await expect(page.getByText('1 active appointment')).toBeVisible();

  // Rebook freed slot KL-201 with HTML special chars
  await page.getByRole('link', { name: 'Book Appointment', exact: true }).click();
  const rawName = '<script>x</script> & Sons';
  await page.getByRole('textbox', { name: 'Patient Name', exact: true }).fill(rawName);
  await page.getByRole('textbox', { name: 'Phone Number', exact: true }).fill('+60123456789');
  await page.getByRole('combobox', { name: 'Department', exact: true }).selectOption('General Practice');
  await page.getByRole('textbox', { name: 'Date', exact: true }).fill('2026-12-02');
  await page.getByRole('combobox', { name: 'Time Slot', exact: true }).selectOption('09:00');
  await page.getByRole('textbox', { name: 'Reason for Visit', exact: true }).fill('<b>Follow-up</b>');
  await page.getByRole('button', { name: 'Confirm Booking', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/');
  await expect(page.getByText('2 active appointments')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'KL-204' })).toContainText(rawName);
  await expect(page.locator('tbody script, tbody b')).toHaveCount(0);
});
