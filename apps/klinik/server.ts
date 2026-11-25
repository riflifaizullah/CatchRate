import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_SESSIONS = 500;
const COOKIE_NAME = 'klinik_sid';
const MIN_DATE = '2026-11-25';
const MAX_DATE = '2027-02-28';

type Lang = 'id' | 'ms' | 'en';
type Dept = 'general' | 'dental' | 'pediatric';
type ApptStatus = 'scheduled' | 'cancelled';

const LANGS: readonly Lang[] = ['id', 'ms', 'en'];
const DEPTS: readonly Dept[] = ['general', 'dental', 'pediatric'];
const TIME_SLOTS: readonly string[] = ['09:00', '10:00', '11:00', '14:00', '15:00'];

interface Appointment {
  id: string;
  patientName: string;
  phone: string;
  dept: Dept;
  date: string;
  time: string;
  reason: string;
  status: ApptStatus;
}

interface Session {
  lang: Lang;
  nextNum: number;
  appointments: Appointment[];
  flash: string;
}

interface Copy {
  appSubtitle: string;
  navList: string;
  navBook: string;
  listHeading: string;
  bookHeading: string;
  depts: Record<Dept, string>;
  statuses: Record<ApptStatus, string>;
  activeCounter: (n: number) => string;
  filterDept: string;
  allDepts: string;
  filterStatus: string;
  allStatuses: string;
  applyFilter: string;
  emptyList: string;
  colId: string;
  colPatient: string;
  colDept: string;
  colDate: string;
  colTime: string;
  colReason: string;
  colStatus: string;
  colAction: string;
  fieldName: string;
  fieldPhone: string;
  fieldDept: string;
  fieldDate: string;
  fieldTime: string;
  fieldReason: string;
  submitBook: string;
  cancelAction: string;
  confirmTitle: string;
  confirmMsg: (id: string, name: string) => string;
  confirmYes: string;
  confirmKeep: string;
  bookingSuccess: (id: string) => string;
  errNameRequired: string;
  errPhoneInvalid: string;
  errDatePast: string;
  errDateInvalid: string;
  errReasonRequired: string;
  errSlotTaken: string;
  notFound: string;
  months: readonly string[];
  formatDate: (year: number, monthIdx: number, day: number) => string;
}

const COPY: Record<Lang, Copy> = {
  id: {
    appSubtitle: 'Antrean & Janji Temu',
    navList: 'Daftar Janji Temu',
    navBook: 'Buat Janji Temu',
    listHeading: 'Daftar Janji Temu',
    bookHeading: 'Buat Janji Temu',
    depts: {
      general: 'Poli Umum',
      dental: 'Poli Gigi',
      pediatric: 'Poli Anak',
    },
    statuses: {
      scheduled: 'Terjadwal',
      cancelled: 'Dibatalkan',
    },
    activeCounter: (n) => `${n} janji temu aktif`,
    filterDept: 'Filter Poli',
    allDepts: 'Semua Poli',
    filterStatus: 'Filter Status',
    allStatuses: 'Semua Status',
    applyFilter: 'Terapkan',
    emptyList: 'Tidak ada janji temu yang cocok',
    colId: 'Kode',
    colPatient: 'Pasien',
    colDept: 'Poli',
    colDate: 'Tanggal',
    colTime: 'Jam',
    colReason: 'Keluhan',
    colStatus: 'Status',
    colAction: 'Aksi',
    fieldName: 'Nama Pasien',
    fieldPhone: 'Nomor Telepon',
    fieldDept: 'Poli',
    fieldDate: 'Tanggal',
    fieldTime: 'Jam Kunjungan',
    fieldReason: 'Keluhan',
    submitBook: 'Simpan Janji Temu',
    cancelAction: 'Batalkan',
    confirmTitle: 'Konfirmasi Pembatalan',
    confirmMsg: (id, name) => `Batalkan janji temu ${id} atas nama ${name}?`,
    confirmYes: 'Ya, Batalkan',
    confirmKeep: 'Kembali',
    bookingSuccess: (id) => `Janji temu berhasil dibuat: ${id}`,
    errNameRequired: 'Nama pasien wajib diisi',
    errPhoneInvalid: 'Nomor telepon harus berisi 8 sampai 15 angka',
    errDatePast: 'Tanggal kunjungan tidak boleh sebelum 25 November 2026',
    errDateInvalid: 'Tanggal kunjungan tidak valid (25 November 2026 - 28 Februari 2027)',
    errReasonRequired: 'Keluhan wajib diisi',
    errSlotTaken: 'Slot waktu pada poli tersebut sudah terisi',
    notFound: 'Halaman tidak ditemukan',
    months: [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ],
    formatDate(year, monthIdx, day) {
      return `${day} ${this.months[monthIdx]} ${year}`;
    },
  },
  ms: {
    appSubtitle: 'Tempahan Temu Janji',
    navList: 'Senarai Temu Janji',
    navBook: 'Tempah Temu Janji',
    listHeading: 'Senarai Temu Janji',
    bookHeading: 'Tempah Temu Janji',
    depts: {
      general: 'Perubatan Am',
      dental: 'Pergigian',
      pediatric: 'Pediatrik',
    },
    statuses: {
      scheduled: 'Dijadualkan',
      cancelled: 'Batal',
    },
    activeCounter: (n) => `${n} temu janji aktif`,
    filterDept: 'Tapis Jabatan',
    allDepts: 'Semua Jabatan',
    filterStatus: 'Tapis Status',
    allStatuses: 'Semua Status',
    applyFilter: 'Tapis',
    emptyList: 'Tiada temu janji yang sepadan',
    colId: 'Kod',
    colPatient: 'Pesakit',
    colDept: 'Jabatan',
    colDate: 'Tarikh',
    colTime: 'Masa',
    colReason: 'Aduan',
    colStatus: 'Status',
    colAction: 'Tindakan',
    fieldName: 'Nama Pesakit',
    fieldPhone: 'Nombor Telefon',
    fieldDept: 'Jabatan',
    fieldDate: 'Tarikh',
    fieldTime: 'Masa Lawatan',
    fieldReason: 'Aduan',
    submitBook: 'Sahkan Tempahan',
    cancelAction: 'Batal',
    confirmTitle: 'Pengesahan Pembatalan',
    confirmMsg: (id, name) => `Batalkan temu janji ${id} untuk ${name}?`,
    confirmYes: 'Ya, Batal',
    confirmKeep: 'Tidak',
    bookingSuccess: (id) => `Tempahan berjaya disahkan: ${id}`,
    errNameRequired: 'Sila masukkan nama pesakit',
    errPhoneInvalid: 'Nombor telefon mesti mengandungi 8 hingga 15 digit',
    errDatePast: 'Tarikh lawatan tidak boleh sebelum 25 November 2026',
    errDateInvalid: 'Tarikh lawatan tidak sah (25 November 2026 - 28 Februari 2027)',
    errReasonRequired: 'Sila nyatakan aduan anda',
    errSlotTaken: 'Slot masa bagi jabatan tersebut telah ditempah',
    notFound: 'Halaman tidak ditemui',
    months: [
      'Januari',
      'Februari',
      'Mac',
      'April',
      'Mei',
      'Jun',
      'Julai',
      'Ogos',
      'September',
      'Oktober',
      'November',
      'Disember',
    ],
    formatDate(year, monthIdx, day) {
      return `${day} ${this.months[monthIdx]} ${year}`;
    },
  },
  en: {
    appSubtitle: 'Appointments',
    navList: 'Appointments',
    navBook: 'Book Appointment',
    listHeading: 'Appointments',
    bookHeading: 'Book Appointment',
    depts: {
      general: 'General Practice',
      dental: 'Dental',
      pediatric: 'Pediatrics',
    },
    statuses: {
      scheduled: 'Scheduled',
      cancelled: 'Cancelled',
    },
    activeCounter: (n) => (n === 1 ? '1 active appointment' : `${n} active appointments`),
    filterDept: 'Filter Department',
    allDepts: 'All Departments',
    filterStatus: 'Filter Status',
    allStatuses: 'All Statuses',
    applyFilter: 'Apply',
    emptyList: 'No matching appointments',
    colId: 'ID',
    colPatient: 'Patient',
    colDept: 'Department',
    colDate: 'Date',
    colTime: 'Time',
    colReason: 'Reason',
    colStatus: 'Status',
    colAction: 'Action',
    fieldName: 'Patient Name',
    fieldPhone: 'Phone Number',
    fieldDept: 'Department',
    fieldDate: 'Date',
    fieldTime: 'Time Slot',
    fieldReason: 'Reason for Visit',
    submitBook: 'Confirm Booking',
    cancelAction: 'Cancel',
    confirmTitle: 'Confirm Cancellation',
    confirmMsg: (id, name) => `Cancel appointment ${id} for ${name}?`,
    confirmYes: 'Yes, Cancel',
    confirmKeep: 'Keep',
    bookingSuccess: (id) => `Appointment confirmed: ${id}`,
    errNameRequired: 'Patient name is required',
    errPhoneInvalid: 'Phone number must be 8 to 15 digits',
    errDatePast: 'Appointment date cannot be before November 25, 2026',
    errDateInvalid: 'Invalid appointment date (November 25, 2026 - February 28, 2027)',
    errReasonRequired: 'Reason for visit is required',
    errSlotTaken: 'This time slot is already booked for the selected department',
    notFound: 'Page not found',
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    formatDate(year, monthIdx, day) {
      return `${this.months[monthIdx]} ${day}, ${year}`;
    },
  },
};

const SEED_APPOINTMENTS: readonly Appointment[] = [
  {
    id: 'KL-201',
    patientName: 'Siti Rahayu',
    phone: '+628123456789',
    dept: 'general',
    date: '2026-12-02',
    time: '09:00',
    reason: 'Demam dan batuk',
    status: 'scheduled',
  },
  {
    id: 'KL-202',
    patientName: 'Ahmad Faizal',
    phone: '+60123456789',
    dept: 'dental',
    date: '2026-12-05',
    time: '10:00',
    reason: 'Pemeriksaan gigi rutin',
    status: 'scheduled',
  },
  {
    id: 'KL-203',
    patientName: 'Mei Ling Tan',
    phone: '+6591234567',
    dept: 'pediatric',
    date: '2026-12-10',
    time: '14:00',
    reason: 'Imunisasi anak',
    status: 'scheduled',
  },
];

const sessions = new Map<string, Session>();

function createFreshSession(): Session {
  return {
    lang: 'id',
    nextNum: 204,
    appointments: SEED_APPOINTMENTS.map((a) => ({ ...a })),
    flash: '',
  };
}

function getOrCreateSession(req: http.IncomingMessage): { id: string; session: Session; isNew: boolean } {
  const cookieHeader = req.headers.cookie || '';
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === COOKIE_NAME) {
      const id = rest.join('=').trim();
      const existing = sessions.get(id);
      if (existing) {
        sessions.delete(id);
        sessions.set(id, existing);
        return { id, session: existing, isNew: false };
      }
    }
  }
  const id = crypto.randomBytes(12).toString('hex');
  if (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (oldest !== undefined) sessions.delete(oldest);
  }
  const session = createFreshSession();
  sessions.set(id, session);
  return { id, session, isNew: true };
}

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sendHtml(
  res: http.ServerResponse,
  statusCode: number,
  html: string,
  sessionInfo: { id: string; isNew: boolean },
): void {
  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
  };
  if (sessionInfo.isNew) {
    headers['Set-Cookie'] = `${COOKIE_NAME}=${sessionInfo.id}; Path=/; HttpOnly; SameSite=Lax`;
  }
  res.writeHead(statusCode, headers);
  res.end(html);
}

function redirect(res: http.ServerResponse, location: string): void {
  res.writeHead(303, { Location: location });
  res.end();
}

function readFormBody(req: http.IncomingMessage): Promise<URLSearchParams> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 64 * 1024) {
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

function parseIsoDate(raw: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

function formatLocalizedDate(isoDate: string, lang: Lang): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  return COPY[lang].formatDate(parsed.year, parsed.month - 1, parsed.day);
}

function renderLayout(lang: Lang, currentPath: string, title: string, body: string): string {
  const c = COPY[lang];
  const safeNext = currentPath.startsWith('/') && !currentPath.startsWith('//') ? currentPath : '/';
  const langButtons: Array<[Lang, string]> = [
    ['id', 'Bahasa Indonesia'],
    ['ms', 'Bahasa Melayu'],
    ['en', 'English'],
  ];
  const switcherHtml = langButtons
    .map(
      ([code, label]) => `<form method="post" action="/lang" class="inline-form">
        <input type="hidden" name="code" value="${code}">
        <input type="hidden" name="next" value="${esc(safeNext)}">
        <button type="submit" class="lang-btn" aria-pressed="${lang === code ? 'true' : 'false'}">${label}</button>
      </form>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${esc(title)} — Klinik Sejahtera</title>
  <link rel="stylesheet" href="/public/style.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">Klinik Sejahtera — ${esc(c.appSubtitle)}</div>
    <nav aria-label="Main">
      <a href="/">${esc(c.navList)}</a>
      <a href="/book">${esc(c.navBook)}</a>
    </nav>
    <div class="lang-switcher" role="group" aria-label="Language">
      ${switcherHtml}
    </div>
  </header>
  <main class="container">
    ${body}
  </main>
  <div id="confirm-backdrop" class="modal-backdrop" hidden>
    <div id="confirm-dialog" class="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <h2 id="dialog-title">${esc(c.confirmTitle)}</h2>
      <p id="dialog-message"></p>
      <div class="modal-actions">
        <button id="dialog-cancel" type="button">${esc(c.confirmKeep)}</button>
        <button id="dialog-confirm" type="button" class="danger">${esc(c.confirmYes)}</button>
      </div>
    </div>
  </div>
  <script src="/public/dialog.js" defer></script>
</body>
</html>`;
}

function renderListPage(session: Session, query: URLSearchParams): string {
  const c = COPY[session.lang];
  const deptFilter = query.get('dept') || 'all';
  const statusFilter = query.get('status') || 'all';

  const activeCount = session.appointments.filter((a) => a.status === 'scheduled').length;
  const flash = session.flash;
  session.flash = '';
  const flashHtml = flash ? `<div class="notice" role="status">${esc(flash)}</div>` : '';

  const filtered = session.appointments
    .filter((a) => {
      if (deptFilter !== 'all' && a.dept !== deptFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return true;
    })
    .slice()
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = a.time.localeCompare(b.time);
      if (timeCmp !== 0) return timeCmp;
      return a.id.localeCompare(b.id);
    });

  const deptOptions = `<option value="all"${deptFilter === 'all' ? ' selected' : ''}>${esc(c.allDepts)}</option>${DEPTS.map(
    (d) => `<option value="${d}"${deptFilter === d ? ' selected' : ''}>${esc(c.depts[d])}</option>`,
  ).join('')}`;

  const statusOptions = `<option value="all"${statusFilter === 'all' ? ' selected' : ''}>${esc(c.allStatuses)}</option>
    <option value="scheduled"${statusFilter === 'scheduled' ? ' selected' : ''}>${esc(c.statuses.scheduled)}</option>
    <option value="cancelled"${statusFilter === 'cancelled' ? ' selected' : ''}>${esc(c.statuses.cancelled)}</option>`;

  const rowsHtml = filtered
    .map((a) => {
      const actionCell =
        a.status === 'scheduled'
          ? `<form method="post" action="/appointments/${esc(a.id)}/cancel" class="inline-form">
              <button type="button" class="danger js-cancel-btn" data-confirm-message="${esc(c.confirmMsg(a.id, a.patientName))}">${esc(c.cancelAction)}</button>
            </form>`
          : '—';
      return `<tr>
        <td>${esc(a.id)}</td>
        <td>${esc(a.patientName)}</td>
        <td>${esc(c.depts[a.dept])}</td>
        <td>${esc(formatLocalizedDate(a.date, session.lang))}</td>
        <td>${esc(a.time)}</td>
        <td>${esc(a.reason)}</td>
        <td>${esc(c.statuses[a.status])}</td>
        <td>${actionCell}</td>
      </tr>`;
    })
    .join('');

  const tableHtml =
    filtered.length === 0
      ? `<p role="status">${esc(c.emptyList)}</p>`
      : `<table aria-label="${esc(c.listHeading)}">
          <thead>
            <tr>
              <th>${esc(c.colId)}</th>
              <th>${esc(c.colPatient)}</th>
              <th>${esc(c.colDept)}</th>
              <th>${esc(c.colDate)}</th>
              <th>${esc(c.colTime)}</th>
              <th>${esc(c.colReason)}</th>
              <th>${esc(c.colStatus)}</th>
              <th>${esc(c.colAction)}</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

  const currentUrl = query.toString() ? `/?${query.toString()}` : '/';
  return renderLayout(
    session.lang,
    currentUrl,
    c.listHeading,
    `<h1>${esc(c.listHeading)}</h1>
    ${flashHtml}
    <p class="counter" role="status">${esc(c.activeCounter(activeCount))}</p>

    <section class="card" aria-label="${esc(c.filterDept)}">
      <form method="get" action="/" class="controls-row">
        <div class="field">
          <label for="filter-dept">${esc(c.filterDept)}</label>
          <select id="filter-dept" name="dept">${deptOptions}</select>
        </div>
        <div class="field">
          <label for="filter-status">${esc(c.filterStatus)}</label>
          <select id="filter-status" name="status">${statusOptions}</select>
        </div>
        <div class="field field-btn">
          <button type="submit">${esc(c.applyFilter)}</button>
        </div>
      </form>
    </section>

    <section class="card">
      ${tableHtml}
    </section>`,
  );
}

interface BookingValues {
  patientName: string;
  phone: string;
  dept: Dept;
  date: string;
  time: string;
  reason: string;
}

function renderBookPage(lang: Lang, values: BookingValues, error: string): string {
  const c = COPY[lang];
  const errHtml = error ? `<div class="alert" role="alert">${esc(error)}</div>` : '';
  const deptOptions = DEPTS.map(
    (d) => `<option value="${d}"${values.dept === d ? ' selected' : ''}>${esc(c.depts[d])}</option>`,
  ).join('');
  const timeOptions = TIME_SLOTS.map(
    (slot) => `<option value="${slot}"${values.time === slot ? ' selected' : ''}>${slot}</option>`,
  ).join('');

  return renderLayout(
    lang,
    '/book',
    c.bookHeading,
    `<section class="card">
      <h1>${esc(c.bookHeading)}</h1>
      ${errHtml}
      <form method="post" action="/book" novalidate>
        <div class="field">
          <label for="patient-name">${esc(c.fieldName)}</label>
          <input id="patient-name" name="patientName" type="text" value="${esc(values.patientName)}">
        </div>
        <div class="field">
          <label for="phone">${esc(c.fieldPhone)}</label>
          <input id="phone" name="phone" type="text" value="${esc(values.phone)}">
        </div>
        <div class="field">
          <label for="dept">${esc(c.fieldDept)}</label>
          <select id="dept" name="dept">${deptOptions}</select>
        </div>
        <div class="field">
          <label for="date">${esc(c.fieldDate)}</label>
          <input id="date" name="date" type="text" placeholder="YYYY-MM-DD" value="${esc(values.date)}">
        </div>
        <div class="field">
          <label for="time">${esc(c.fieldTime)}</label>
          <select id="time" name="time">${timeOptions}</select>
        </div>
        <div class="field">
          <label for="reason">${esc(c.fieldReason)}</label>
          <textarea id="reason" name="reason" rows="3">${esc(values.reason)}</textarea>
        </div>
        <button type="submit">${esc(c.submitBook)}</button>
      </form>
    </section>`,
  );
}

function validateBooking(session: Session, values: BookingValues): string | null {
  const c = COPY[session.lang];
  const name = values.patientName.trim();
  const phone = values.phone.trim();
  const date = values.date.trim();
  const reason = values.reason.trim();

  if (!name) return c.errNameRequired;
  if (!/^\+?\d{8,15}$/.test(phone)) return c.errPhoneInvalid;
  const parsedDate = parseIsoDate(date);
  if (!parsedDate) return c.errDateInvalid;
  if (date < MIN_DATE) return c.errDatePast;
  if (date > MAX_DATE) return c.errDateInvalid;
  if (!reason) return c.errReasonRequired;

  const conflict = session.appointments.some(
    (a) =>
      a.status === 'scheduled' &&
      a.dept === values.dept &&
      a.date === date &&
      a.time === values.time,
  );
  if (conflict) return c.errSlotTaken;
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, app: 'klinik' }));
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/public/')) {
    const rel = pathname.slice('/public/'.length);
    const full = path.resolve(PUBLIC_DIR, rel);
    if (!full.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(full)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const contentType = rel.endsWith('.js')
      ? 'application/javascript; charset=utf-8'
      : rel.endsWith('.css')
        ? 'text/css; charset=utf-8'
        : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(fs.readFileSync(full));
    return;
  }

  const sessionInfo = getOrCreateSession(req);
  const { session } = sessionInfo;

  if (req.method === 'POST' && pathname === '/lang') {
    const body = await readFormBody(req);
    const code = body.get('code') || 'id';
    const next = body.get('next') || '/';
    if ((LANGS as readonly string[]).includes(code)) {
      session.lang = code as Lang;
    }
    const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/';
    redirect(res, safeNext);
    return;
  }

  if (req.method === 'GET' && pathname === '/') {
    sendHtml(res, 200, renderListPage(session, url.searchParams), sessionInfo);
    return;
  }

  if (req.method === 'GET' && pathname === '/book') {
    sendHtml(
      res,
      200,
      renderBookPage(
        session.lang,
        { patientName: '', phone: '', dept: 'general', date: '2026-12-03', time: '09:00', reason: '' },
        '',
      ),
      sessionInfo,
    );
    return;
  }

  if (req.method === 'POST' && pathname === '/book') {
    const body = await readFormBody(req);
    const rawDept = body.get('dept') || 'general';
    const rawTime = body.get('time') || '09:00';
    const values: BookingValues = {
      patientName: body.get('patientName') || '',
      phone: body.get('phone') || '',
      dept: (DEPTS as readonly string[]).includes(rawDept) ? (rawDept as Dept) : 'general',
      date: body.get('date') || '',
      time: TIME_SLOTS.includes(rawTime) ? rawTime : '09:00',
      reason: body.get('reason') || '',
    };
    const error = validateBooking(session, values);
    if (error) {
      sendHtml(res, 200, renderBookPage(session.lang, values, error), sessionInfo);
      return;
    }
    const id = `KL-${session.nextNum++}`;
    session.appointments.push({
      id,
      patientName: values.patientName.trim(),
      phone: values.phone.trim(),
      dept: values.dept,
      date: values.date.trim(),
      time: values.time,
      reason: values.reason.trim(),
      status: 'scheduled',
    });
    session.flash = COPY[session.lang].bookingSuccess(id);
    redirect(res, '/');
    return;
  }

  const cancelMatch = /^\/appointments\/(KL-\d+)\/cancel$/.exec(pathname);
  if (req.method === 'POST' && cancelMatch) {
    const appt = session.appointments.find((a) => a.id === cancelMatch[1]);
    if (appt && appt.status === 'scheduled') {
      appt.status = 'cancelled';
    }
    redirect(res, '/');
    return;
  }

  const c = COPY[session.lang];
  sendHtml(
    res,
    404,
    renderLayout(session.lang, '/', c.notFound, `<h1>${esc(c.notFound)}</h1><p><a href="/">${esc(c.navList)}</a></p>`),
    sessionInfo,
  );
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    process.stdout.write(`READY ${addr.port}\n`);
  }
});
