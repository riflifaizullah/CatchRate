# Klinik Sejahtera Specification (`klinik`)

Trilingual clinic appointment app supporting Indonesian (`id`, default), Malay (`ms`), and English (`en`). Fixed today date is `2026-11-25`; new IDs start at `KL-204`.

## Seeded Appointments

- `KL-201`: `Siti Rahayu` | `+628123456789` | `general` | `2026-12-02` | `09:00` | `Demam dan batuk` | active
- `KL-202`: `Ahmad Faizal` | `+60123456789` | `dental` | `2026-12-05` | `10:00` | `Pemeriksaan gigi rutin` | active
- `KL-203`: `Mei Ling Tan` | `+6591234567` | `pediatric` | `2026-12-10` | `14:00` | `Imunisasi anak` | active

## Localized Labels (`id` | `ms` | `en`)

- Nav list / book: `Daftar Janji Temu` / `Buat Janji Temu` | `Senarai Temu Janji` / `Tempah Temu Janji` | `Appointments` / `Book Appointment`
- Departments (`general`/`dental`/`pediatric`): `Poli Umum`/`Poli Gigi`/`Poli Anak` | `Perubatan Am`/`Pergigian`/`Pediatrik` | `General Practice`/`Dental`/`Pediatrics`
- Status (`scheduled`/`cancelled`): `Terjadwal`/`Dibatalkan` | `Dijadualkan`/`Batal` | `Scheduled`/`Cancelled`
- Counter: `<n> janji temu aktif` | `<n> temu janji aktif` | `1 active appointment` / `<n> active appointments`
- Form labels: `Nama Pasien`, `Nomor Telepon`, `Poli`, `Tanggal`, `Jam Kunjungan`, `Keluhan` | `Nama Pesakit`, `Nombor Telefon`, `Jabatan`, `Tarikh`, `Masa Lawatan`, `Aduan` | `Patient Name`, `Phone Number`, `Department`, `Date`, `Time Slot`, `Reason for Visit`
- Submit / Cancel: `Simpan Janji Temu` / `Batalkan` | `Sahkan Tempahan` / `Batal` | `Confirm Booking` / `Cancel`

## Requirements

1. **R1 — Default Indonesian locale and seeded list**: Fresh sessions start with `<html lang="id">`, list `KL-201`, `KL-202`, `KL-203` in chronological order (date ascending, time ascending), and show `3 janji temu aktif`.

2. **R2 — Language switcher and persistence**: Buttons `Bahasa Indonesia`, `Bahasa Melayu`, `English` (`aria-pressed`) update `<html lang>`, labels, departments, statuses, and messages, persisting across navigation and reloads.

3. **R3 — Localized date formatting**: Dates render as `2 Desember 2026` (`id`), `2 Disember 2026` (`ms`), and `December 2, 2026` (`en`).

4. **R4 — Navigation**: Top nav (`Main`) moves between `/` and `/book` using localized link names while keeping the selected language.

5. **R5 — Book appointment**: Valid `/book` submission creates `KL-204` (active), redirects to `/` with confirmation (`Janji temu berhasil dibuat: KL-204` | `Tempahan berjaya disahkan: KL-204` | `Appointment confirmed: KL-204`), updates counter, and persists on reload.

6. **R6 — Required-field validation**: Empty name or reason fails in `role="alert"` preserving inputs:
   - Name: `Nama pasien wajib diisi` | `Sila masukkan nama pesakit` | `Patient name is required`
   - Reason: `Keluhan wajib diisi` | `Sila nyatakan aduan anda` | `Reason for visit is required`

7. **R7 — Phone validation**: Phone requires optional `+` plus 8–15 digits. Otherwise fails with `Nomor telepon harus berisi 8 sampai 15 angka` | `Nombor telefon mesti mengandungi 8 hingga 15 digit` | `Phone number must be 8 to 15 digits`.

8. **R8 — Date boundary validation**: Must be a real `YYYY-MM-DD` date between `2026-11-25` and `2027-02-28`. Earlier dates fail with `Tanggal kunjungan tidak boleh sebelum 25 November 2026` | `Tarikh lawatan tidak boleh sebelum 25 November 2026` | `Appointment date cannot be before November 25, 2026`. Malformed or later dates fail with `Tanggal kunjungan tidak valid (25 November 2026 - 28 Februari 2027)` | `Tarikh lawatan tidak sah (25 November 2026 - 28 Februari 2027)` | `Invalid appointment date (November 25, 2026 - February 28, 2027)`.

9. **R9 — Double-booking prevention**: Booking the same department, date, and slot (`09:00`, `10:00`, `11:00`, `14:00`, `15:00`) as an active appointment fails with `Slot waktu pada poli tersebut sudah terisi` | `Slot masa bagi jabatan tersebut telah ditempah` | `This time slot is already booked for the selected department`. Different departments or cancelled slots succeed.

10. **R10 — Department and status filtering**: Filtering `/` by department and/or status updates rows; zero matches show `Tidak ada janji temu yang cocok` | `Tiada temu janji yang sepadan` | `No matching appointments`.

11. **R11 — Cancel with confirmation**: Row cancel opens modal (`Konfirmasi Pembatalan` | `Pengesahan Pembatalan` | `Confirm Cancellation`) with back (`Kembali` | `Tidak` | `Keep`) and confirm (`Ya, Batalkan` | `Ya, Batal` | `Yes, Cancel`). Confirming marks cancelled, removes its cancel button, decrements counter, and frees its slot.

12. **R12 — Accessibility and escaping**: `<html lang>` matches locale, every control has a `<label>`, modal has `role="dialog"` and `aria-modal="true"`, and HTML special characters render literally.
