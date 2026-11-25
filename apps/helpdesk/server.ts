import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_SESSIONS = 500;
const COOKIE_NAME = 'helpdesk_sid';
const FIXED_TODAY = '2026-11-25';
const PAGE_SIZE = 5;

const VALID_EMAIL = 'agent@desklite.local';
const VALID_PASSWORD = 'desk-pass-2026';

type Status = 'Open' | 'In Progress' | 'Resolved';
type Priority = 'Urgent' | 'High' | 'Medium' | 'Low';

const STATUSES: readonly Status[] = ['Open', 'In Progress', 'Resolved'];
const PRIORITIES: readonly Priority[] = ['Urgent', 'High', 'Medium', 'Low'];
const PRIORITY_RANK: Record<Priority, number> = {
  Urgent: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

interface Ticket {
  id: string;
  num: number;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee: string;
  updated: string;
  resolutionNote: string;
}

interface Session {
  authenticated: boolean;
  nextNum: number;
  tickets: Ticket[];
  flash: string;
}

const SEED_TICKETS: readonly Ticket[] = [
  {
    id: 'TK-101',
    num: 101,
    title: 'Printer jam on floor 2',
    description: 'Laser printer near reception jams on duplex jobs.',
    status: 'Open',
    priority: 'High',
    assignee: 'Amina',
    updated: '2026-11-25',
    resolutionNote: '',
  },
  {
    id: 'TK-102',
    num: 102,
    title: 'VPN drops every hour',
    description: 'Remote agents disconnect from corporate VPN every 60 minutes.',
    status: 'Open',
    priority: 'Urgent',
    assignee: 'Budi',
    updated: '2026-11-24',
    resolutionNote: '',
  },
  {
    id: 'TK-103',
    num: 103,
    title: 'New monitor request',
    description: 'Second 24-inch display requested for finance desk.',
    status: 'In Progress',
    priority: 'Low',
    assignee: 'Amina',
    updated: '2026-11-23',
    resolutionNote: '',
  },
  {
    id: 'TK-104',
    num: 104,
    title: 'Email signature broken',
    description: 'Company logo image does not align in webmail.',
    status: 'Resolved',
    priority: 'Low',
    assignee: 'Chong',
    updated: '2026-11-22',
    resolutionNote: 'Updated HTML signature template.',
  },
  {
    id: 'TK-105',
    num: 105,
    title: 'Payroll login locked',
    description: 'HR manager locked out after password rotation.',
    status: 'Open',
    priority: 'Urgent',
    assignee: 'Budi',
    updated: '2026-11-21',
    resolutionNote: '',
  },
  {
    id: 'TK-106',
    num: 106,
    title: 'Wifi slow in meeting room B',
    description: 'Throughput drops below 5 Mbps during video calls.',
    status: 'In Progress',
    priority: 'Medium',
    assignee: 'Amina',
    updated: '2026-11-20',
    resolutionNote: '',
  },
  {
    id: 'TK-107',
    num: 107,
    title: 'Keyboard replacement',
    description: 'Spacebar sticks on workstation 14.',
    status: 'Resolved',
    priority: 'Low',
    assignee: 'Chong',
    updated: '2026-11-19',
    resolutionNote: 'Replaced with spare mechanical keyboard.',
  },
  {
    id: 'TK-108',
    num: 108,
    title: 'Invoice PDF export timeout',
    description: 'Monthly batch export times out after 30 seconds.',
    status: 'Open',
    priority: 'High',
    assignee: 'Budi',
    updated: '2026-11-18',
    resolutionNote: '',
  },
];

const sessions = new Map<string, Session>();

function createFreshSession(): Session {
  return {
    authenticated: false,
    nextNum: 109,
    tickets: SEED_TICKETS.map((t) => ({ ...t })),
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
    req.on('end', () => {
      resolve(new URLSearchParams(Buffer.concat(chunks).toString('utf8')));
    });
    req.on('error', reject);
  });
}

function renderLayout(title: string, authenticated: boolean, body: string): string {
  const nav = authenticated
    ? `<nav aria-label="Main">
        <a href="/tickets">Tickets</a>
        <a href="/tickets/new">New ticket</a>
        <form method="post" action="/logout" class="inline-form">
          <button type="submit">Sign out</button>
        </form>
      </nav>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${esc(title)} — DeskLite</title>
  <link rel="stylesheet" href="/public/style.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">DeskLite</div>
    ${nav}
  </header>
  <main class="container">
    ${body}
  </main>
  <div id="confirm-backdrop" class="modal-backdrop" hidden>
    <div id="confirm-dialog" class="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <h2 id="dialog-title">Confirm delete</h2>
      <p id="dialog-message"></p>
      <div class="modal-actions">
        <button id="dialog-cancel" type="button">Cancel</button>
        <button id="dialog-confirm" type="button" class="danger">Confirm</button>
      </div>
    </div>
  </div>
  <script src="/public/dialog.js" defer></script>
</body>
</html>`;
}

function renderLoginPage(error: string, email: string): string {
  const errHtml = error ? `<div class="alert" role="alert">${esc(error)}</div>` : '';
  return renderLayout(
    'Sign in',
    false,
    `<section class="card auth-card">
      <h1>Sign in to DeskLite</h1>
      ${errHtml}
      <form method="post" action="/login" novalidate>
        <div class="field">
          <label for="email">Email</label>
          <input id="email" name="email" type="text" value="${esc(email)}" autocomplete="username">
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password">
        </div>
        <button type="submit">Sign in</button>
      </form>
    </section>`,
  );
}

function renderTicketsPage(session: Session, query: URLSearchParams): string {
  const statusFilter = query.get('status') || 'All';
  const priorityFilter = query.get('priority') || 'All';
  const search = (query.get('search') || '').trim();
  const sort = query.get('sort') || 'newest';
  const rawPage = Number.parseInt(query.get('page') || '1', 10);

  const openCount = session.tickets.filter((t) => t.status === 'Open').length;
  const inProgressCount = session.tickets.filter((t) => t.status === 'In Progress').length;
  const resolvedCount = session.tickets.filter((t) => t.status === 'Resolved').length;

  const needle = search.toLowerCase();
  const filtered = session.tickets.filter((t) => {
    if (statusFilter !== 'All' && t.status !== statusFilter) return false;
    if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
    if (needle && !t.id.toLowerCase().includes(needle) && !t.title.toLowerCase().includes(needle)) {
      return false;
    }
    return true;
  });

  const sorted = filtered.slice();
  if (sort === 'priority') {
    sorted.sort((a, b) => {
      const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      return diff !== 0 ? diff : a.num - b.num;
    });
  } else if (sort === 'title') {
    sorted.sort((a, b) => {
      const diff = a.title.toLowerCase().localeCompare(b.title.toLowerCase());
      return diff !== 0 ? diff : a.num - b.num;
    });
  } else {
    sorted.sort((a, b) => {
      const diff = b.updated.localeCompare(a.updated);
      return diff !== 0 ? diff : b.num - a.num;
    });
  }

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isNaN(rawPage) ? 1 : Math.min(totalPages, Math.max(1, rawPage));
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageItems = sorted.slice(startIdx, startIdx + PAGE_SIZE);

  const rangeText =
    total === 0
      ? 'Showing 0 of 0 tickets'
      : `Showing ${startIdx + 1}-${startIdx + pageItems.length} of ${total} tickets`;

  const flash = session.flash;
  session.flash = '';
  const flashHtml = flash ? `<div class="notice" role="status">${esc(flash)}</div>` : '';

  const statusOptions = ['All', ...STATUSES]
    .map((s) => `<option value="${esc(s)}"${statusFilter === s ? ' selected' : ''}>${esc(s)}</option>`)
    .join('');

  const priorityOptions = ['All', ...PRIORITIES]
    .map((p) => `<option value="${esc(p)}"${priorityFilter === p ? ' selected' : ''}>${esc(p)}</option>`)
    .join('');

  const sortOptions: Array<[string, string]> = [
    ['newest', 'Newest first'],
    ['priority', 'Priority (highest first)'],
    ['title', 'Title (A-Z)'],
  ];
  const sortOptionsHtml = sortOptions
    .map(([val, label]) => `<option value="${val}"${sort === val ? ' selected' : ''}>${esc(label)}</option>`)
    .join('');

  const rowsHtml = pageItems
    .map(
      (t) => `<tr>
        <td>${esc(t.id)}</td>
        <td><a href="/tickets/${esc(t.id)}">${esc(t.title)}</a></td>
        <td>${esc(t.status)}</td>
        <td>${esc(t.priority)}</td>
        <td>${esc(t.assignee)}</td>
        <td>${esc(t.updated)}</td>
        <td class="actions-cell">
          <a href="/tickets/${esc(t.id)}/edit">Edit</a>
          <form method="post" action="/tickets/${esc(t.id)}/delete" class="inline-form">
            <button type="button" class="danger js-delete-btn" data-confirm-message="Delete ticket ${esc(t.id)}: ${esc(t.title)}?">Delete</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  const tableSection =
    pageItems.length === 0
      ? `<p role="status">No tickets found</p>`
      : `<table aria-label="Tickets">
          <thead>
            <tr>
              <th>ID</th>
              <th>Title</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Assignee</th>
              <th>Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

  const hiddenFilterInputs = `
    <input type="hidden" name="status" value="${esc(statusFilter)}">
    <input type="hidden" name="priority" value="${esc(priorityFilter)}">
    <input type="hidden" name="search" value="${esc(search)}">
    <input type="hidden" name="sort" value="${esc(sort)}">`;

  return renderLayout(
    'Tickets',
    true,
    `<h1>Tickets</h1>
    ${flashHtml}
    <div class="stats-bar" aria-label="Ticket counts">
      <span>Open: ${openCount}</span>
      <span>In Progress: ${inProgressCount}</span>
      <span>Resolved: ${resolvedCount}</span>
    </div>

    <section class="card" aria-label="Filter tickets">
      <form method="get" action="/tickets" class="controls-row">
        <div class="field">
          <label for="filter-status">Status</label>
          <select id="filter-status" name="status">${statusOptions}</select>
        </div>
        <div class="field">
          <label for="filter-priority">Priority</label>
          <select id="filter-priority" name="priority">${priorityOptions}</select>
        </div>
        <div class="field">
          <label for="filter-search">Search</label>
          <input id="filter-search" name="search" type="text" value="${esc(search)}">
        </div>
        <div class="field">
          <label for="filter-sort">Sort</label>
          <select id="filter-sort" name="sort">${sortOptionsHtml}</select>
        </div>
        <div class="field field-btn">
          <button type="submit">Apply filters</button>
        </div>
        <div class="field field-btn">
          <a href="/tickets" class="btn-link">Clear filters</a>
        </div>
      </form>
    </section>

    <section class="card">
      <div class="table-header">
        <p class="range-summary">${esc(rangeText)}</p>
        <a href="/tickets/new" class="btn-link">New ticket</a>
      </div>
      ${tableSection}
      <div class="pagination">
        <form method="get" action="/tickets" class="inline-form">
          ${hiddenFilterInputs}
          <input type="hidden" name="page" value="${Math.max(1, page - 1)}">
          <button type="submit"${page <= 1 ? ' disabled' : ''}>Previous</button>
        </form>
        <span>Page ${page} of ${totalPages}</span>
        <form method="get" action="/tickets" class="inline-form">
          ${hiddenFilterInputs}
          <input type="hidden" name="page" value="${Math.min(totalPages, page + 1)}">
          <button type="submit"${page >= totalPages ? ' disabled' : ''}>Next</button>
        </form>
      </div>
    </section>`,
  );
}

interface TicketFormValues {
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee: string;
  resolutionNote: string;
}

function validateTicketForm(values: TicketFormValues, isEdit: boolean): string | null {
  const title = values.title.trim();
  const description = values.description.trim();
  const assignee = values.assignee.trim();
  const resolutionNote = values.resolutionNote.trim();

  if (!title) return 'Title is required';
  if (title.length < 5) return 'Title must be at least 5 characters';
  if (title.length > 80) return 'Title must be 80 characters or fewer';
  if (!description) return 'Description is required';
  if (description.length > 500) return 'Description must be 500 characters or fewer';
  if (!assignee) return 'Assignee is required';
  if (isEdit && values.status === 'Resolved' && !resolutionNote) {
    return 'Resolution note is required when resolving a ticket';
  }
  return null;
}

function renderTicketFormPage(
  mode: 'create' | 'edit',
  values: TicketFormValues,
  error: string,
  ticketId?: string,
): string {
  const heading = mode === 'create' ? 'New ticket' : `Edit ${ticketId}`;
  const action = mode === 'create' ? '/tickets/new' : `/tickets/${ticketId}/edit`;
  const submitLabel = mode === 'create' ? 'Create ticket' : 'Save changes';
  const cancelHref = mode === 'create' ? '/tickets' : `/tickets/${ticketId}`;
  const errHtml = error ? `<div class="alert" role="alert">${esc(error)}</div>` : '';

  const priorityOptions = PRIORITIES.map(
    (p) => `<option value="${esc(p)}"${values.priority === p ? ' selected' : ''}>${esc(p)}</option>`,
  ).join('');

  const statusField =
    mode === 'edit'
      ? `<div class="field">
          <label for="ticket-status">Status</label>
          <select id="ticket-status" name="status">
            ${STATUSES.map((s) => `<option value="${esc(s)}"${values.status === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
        </div>`
      : '';

  const resolutionField =
    mode === 'edit'
      ? `<div class="field">
          <label for="ticket-resolution">Resolution note</label>
          <textarea id="ticket-resolution" name="resolutionNote" rows="3">${esc(values.resolutionNote)}</textarea>
        </div>`
      : '';

  return renderLayout(
    heading,
    true,
    `<section class="card">
      <h1>${esc(heading)}</h1>
      ${errHtml}
      <form method="post" action="${esc(action)}" novalidate>
        <div class="field">
          <label for="ticket-title">Title</label>
          <input id="ticket-title" name="title" type="text" value="${esc(values.title)}">
        </div>
        <div class="field">
          <label for="ticket-desc">Description</label>
          <textarea id="ticket-desc" name="description" rows="4">${esc(values.description)}</textarea>
        </div>
        ${statusField}
        <div class="field">
          <label for="ticket-priority">Priority</label>
          <select id="ticket-priority" name="priority">${priorityOptions}</select>
        </div>
        <div class="field">
          <label for="ticket-assignee">Assignee</label>
          <input id="ticket-assignee" name="assignee" type="text" value="${esc(values.assignee)}">
        </div>
        ${resolutionField}
        <div class="form-actions">
          <button type="submit">${esc(submitLabel)}</button>
          <a href="${esc(cancelHref)}" class="btn-link">Cancel</a>
        </div>
      </form>
    </section>`,
  );
}

function renderTicketDetailPage(session: Session, ticket: Ticket): string {
  const flash = session.flash;
  session.flash = '';
  const flashHtml = flash ? `<div class="notice" role="status">${esc(flash)}</div>` : '';
  const resolutionHtml = ticket.resolutionNote
    ? `<dt>Resolution note</dt><dd>${esc(ticket.resolutionNote)}</dd>`
    : '';

  return renderLayout(
    ticket.id,
    true,
    `<section class="card">
      ${flashHtml}
      <h1>${esc(ticket.id)}: ${esc(ticket.title)}</h1>
      <dl class="detail-grid">
        <dt>Status</dt><dd>${esc(ticket.status)}</dd>
        <dt>Priority</dt><dd>${esc(ticket.priority)}</dd>
        <dt>Assignee</dt><dd>${esc(ticket.assignee)}</dd>
        <dt>Updated</dt><dd>${esc(ticket.updated)}</dd>
        <dt>Description</dt><dd>${esc(ticket.description)}</dd>
        ${resolutionHtml}
      </dl>
      <div class="form-actions">
        <a href="/tickets/${esc(ticket.id)}/edit" class="btn-link">Edit ticket</a>
        <form method="post" action="/tickets/${esc(ticket.id)}/delete" class="inline-form">
          <button type="button" class="danger js-delete-btn" data-confirm-message="Delete ticket ${esc(ticket.id)}: ${esc(ticket.title)}?">Delete ticket</button>
        </form>
        <a href="/tickets" class="btn-link">Back to tickets</a>
      </div>
    </section>`,
  );
}

function renderNotFoundPage(authenticated: boolean, heading: string): string {
  const backHref = authenticated ? '/tickets' : '/login';
  const backLabel = authenticated ? 'Back to tickets' : 'Sign in';
  return renderLayout(
    heading,
    authenticated,
    `<section class="card">
      <h1>${esc(heading)}</h1>
      <p><a href="${backHref}">${backLabel}</a></p>
    </section>`,
  );
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, app: 'helpdesk' }));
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

  if (req.method === 'GET' && pathname === '/') {
    redirect(res, session.authenticated ? '/tickets' : '/login');
    return;
  }

  if (req.method === 'GET' && pathname === '/login') {
    if (session.authenticated) {
      redirect(res, '/tickets');
      return;
    }
    sendHtml(res, 200, renderLoginPage('', ''), sessionInfo);
    return;
  }

  if (req.method === 'POST' && pathname === '/login') {
    const body = await readFormBody(req);
    const email = (body.get('email') || '').trim();
    const password = body.get('password') || '';
    if (email === VALID_EMAIL && password === VALID_PASSWORD) {
      session.authenticated = true;
      redirect(res, '/tickets');
      return;
    }
    sendHtml(res, 200, renderLoginPage('Invalid email or password', email), sessionInfo);
    return;
  }

  if (req.method === 'POST' && pathname === '/logout') {
    session.authenticated = false;
    redirect(res, '/login');
    return;
  }

  if (!session.authenticated) {
    redirect(res, '/login');
    return;
  }

  if (req.method === 'GET' && pathname === '/tickets') {
    sendHtml(res, 200, renderTicketsPage(session, url.searchParams), sessionInfo);
    return;
  }

  if (req.method === 'GET' && pathname === '/tickets/new') {
    sendHtml(
      res,
      200,
      renderTicketFormPage(
        'create',
        { title: '', description: '', status: 'Open', priority: 'Medium', assignee: '', resolutionNote: '' },
        '',
      ),
      sessionInfo,
    );
    return;
  }

  if (req.method === 'POST' && pathname === '/tickets/new') {
    const body = await readFormBody(req);
    const rawPriority = body.get('priority') || 'Medium';
    const priority: Priority = (PRIORITIES as readonly string[]).includes(rawPriority)
      ? (rawPriority as Priority)
      : 'Medium';
    const values: TicketFormValues = {
      title: body.get('title') || '',
      description: body.get('description') || '',
      status: 'Open',
      priority,
      assignee: body.get('assignee') || '',
      resolutionNote: '',
    };
    const error = validateTicketForm(values, false);
    if (error) {
      sendHtml(res, 200, renderTicketFormPage('create', values, error), sessionInfo);
      return;
    }
    const num = session.nextNum++;
    const id = `TK-${num}`;
    session.tickets.push({
      id,
      num,
      title: values.title.trim(),
      description: values.description.trim(),
      status: 'Open',
      priority: values.priority,
      assignee: values.assignee.trim(),
      updated: FIXED_TODAY,
      resolutionNote: '',
    });
    session.flash = 'Ticket created';
    redirect(res, `/tickets/${id}`);
    return;
  }

  const editMatch = /^\/tickets\/(TK-\d+)\/edit$/.exec(pathname);
  if (editMatch) {
    const ticket = session.tickets.find((t) => t.id === editMatch[1]);
    if (!ticket) {
      sendHtml(res, 404, renderNotFoundPage(true, 'Ticket not found'), sessionInfo);
      return;
    }
    if (req.method === 'GET') {
      sendHtml(
        res,
        200,
        renderTicketFormPage(
          'edit',
          {
            title: ticket.title,
            description: ticket.description,
            status: ticket.status,
            priority: ticket.priority,
            assignee: ticket.assignee,
            resolutionNote: ticket.resolutionNote,
          },
          '',
          ticket.id,
        ),
        sessionInfo,
      );
      return;
    }
    if (req.method === 'POST') {
      const body = await readFormBody(req);
      const rawStatus = body.get('status') || ticket.status;
      const rawPriority = body.get('priority') || ticket.priority;
      const values: TicketFormValues = {
        title: body.get('title') || '',
        description: body.get('description') || '',
        status: (STATUSES as readonly string[]).includes(rawStatus) ? (rawStatus as Status) : ticket.status,
        priority: (PRIORITIES as readonly string[]).includes(rawPriority)
          ? (rawPriority as Priority)
          : ticket.priority,
        assignee: body.get('assignee') || '',
        resolutionNote: body.get('resolutionNote') || '',
      };
      const error = validateTicketForm(values, true);
      if (error) {
        sendHtml(res, 200, renderTicketFormPage('edit', values, error, ticket.id), sessionInfo);
        return;
      }
      ticket.title = values.title.trim();
      ticket.description = values.description.trim();
      ticket.status = values.status;
      ticket.priority = values.priority;
      ticket.assignee = values.assignee.trim();
      ticket.resolutionNote = values.resolutionNote.trim();
      ticket.updated = FIXED_TODAY;
      session.flash = 'Ticket updated';
      redirect(res, `/tickets/${ticket.id}`);
      return;
    }
  }

  const deleteMatch = /^\/tickets\/(TK-\d+)\/delete$/.exec(pathname);
  if (req.method === 'POST' && deleteMatch) {
    const idx = session.tickets.findIndex((t) => t.id === deleteMatch[1]);
    if (idx === -1) {
      sendHtml(res, 404, renderNotFoundPage(true, 'Ticket not found'), sessionInfo);
      return;
    }
    session.tickets.splice(idx, 1);
    session.flash = 'Ticket deleted';
    redirect(res, '/tickets');
    return;
  }

  const detailMatch = /^\/tickets\/(TK-\d+)$/.exec(pathname);
  if (req.method === 'GET' && detailMatch) {
    const ticket = session.tickets.find((t) => t.id === detailMatch[1]);
    if (!ticket) {
      sendHtml(res, 404, renderNotFoundPage(true, 'Ticket not found'), sessionInfo);
      return;
    }
    sendHtml(res, 200, renderTicketDetailPage(session, ticket), sessionInfo);
    return;
  }

  sendHtml(res, 404, renderNotFoundPage(true, 'Ticket not found'), sessionInfo);
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    process.stdout.write(`READY ${addr.port}\n`);
  }
});
