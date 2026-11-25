import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_SESSIONS = 500;
const COOKIE_NAME = 'tasklist_sid';

interface SessionData {
  createdAt: string;
}

const sessions = new Map<string, SessionData>();

function getOrCreateSession(req: http.IncomingMessage): { id: string; isNew: boolean } {
  const cookieHeader = req.headers.cookie || '';
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === COOKIE_NAME) {
      const id = rest.join('=').trim();
      const existing = sessions.get(id);
      if (existing) {
        sessions.delete(id);
        sessions.set(id, existing);
        return { id, isNew: false };
      }
    }
  }
  const id = crypto.randomBytes(12).toString('hex');
  if (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (oldest !== undefined) sessions.delete(oldest);
  }
  sessions.set(id, { createdAt: '2026-11-25' });
  return { id, isNew: true };
}

function renderLayout(title: string, active: 'list' | 'summary' | 'none', body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title} — PantryCart</title>
  <link rel="stylesheet" href="/public/style.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">PantryCart</div>
    <nav aria-label="Main">
      <a href="/"${active === 'list' ? ' aria-current="page"' : ''}>Shopping List</a>
      <a href="/summary"${active === 'summary' ? ' aria-current="page"' : ''}>Summary</a>
    </nav>
  </header>
  <main class="container">
    ${body}
  </main>
  <script src="/public/app.js" defer></script>
</body>
</html>`;
}

function renderListPage(): string {
  return renderLayout(
    'Shopping List',
    'list',
    `<h1>Shopping List</h1>
    <p id="remaining-counter" class="counter" role="status" aria-live="polite"></p>

    <section aria-label="Add shopping item" class="card">
      <h2>Add Item</h2>
      <form id="add-form" novalidate>
        <div class="form-row">
          <div class="field">
            <label for="item-name">Item name</label>
            <input id="item-name" name="name" type="text" autocomplete="off">
          </div>
          <div class="field">
            <label for="item-category">Category</label>
            <select id="item-category" name="category">
              <option value="Produce">Produce</option>
              <option value="Dairy">Dairy</option>
              <option value="Bakery">Bakery</option>
              <option value="Household">Household</option>
            </select>
          </div>
          <div class="field field-small">
            <label for="item-qty">Quantity</label>
            <input id="item-qty" name="qty" type="number" value="1">
          </div>
          <div class="field field-btn">
            <button type="submit">Add item</button>
          </div>
        </div>
        <div id="form-error" class="alert" role="alert" hidden></div>
      </form>
    </section>

    <section aria-label="Filter and sort" class="card">
      <div class="controls-row">
        <div class="btn-group" role="group" aria-label="Status filter">
          <button type="button" data-status-filter="all" aria-pressed="true">All</button>
          <button type="button" data-status-filter="active" aria-pressed="false">To buy</button>
          <button type="button" data-status-filter="bought" aria-pressed="false">Bought</button>
        </div>
        <div class="field">
          <label for="filter-category">Category filter</label>
          <select id="filter-category">
            <option value="All categories">All categories</option>
            <option value="Produce">Produce</option>
            <option value="Dairy">Dairy</option>
            <option value="Bakery">Bakery</option>
            <option value="Household">Household</option>
          </select>
        </div>
        <div class="field">
          <label for="search-items">Search items</label>
          <input id="search-items" type="text" autocomplete="off">
        </div>
        <div class="field">
          <label for="sort-by">Sort by</label>
          <select id="sort-by">
            <option value="added">Added order</option>
            <option value="name">Name (A-Z)</option>
            <option value="qty">Quantity (high-low)</option>
          </select>
        </div>
        <div class="field field-btn">
          <button id="reset-filters" type="button" disabled>Reset filters</button>
        </div>
      </div>
    </section>

    <section aria-label="Items" class="card">
      <div class="table-header">
        <h2>Items</h2>
        <button id="clear-bought" type="button">Clear bought</button>
      </div>
      <p id="empty-state" role="status" hidden>No matching items</p>
      <table id="items-table" aria-label="Shopping list items">
        <thead>
          <tr>
            <th>Bought</th>
            <th>Item</th>
            <th>Category</th>
            <th>Quantity</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="items-body"></tbody>
      </table>
    </section>

    <div id="confirm-backdrop" class="modal-backdrop" hidden>
      <div id="confirm-dialog" class="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <h2 id="dialog-title">Confirm</h2>
        <p id="dialog-message"></p>
        <div class="modal-actions">
          <button id="dialog-cancel" type="button">Cancel</button>
          <button id="dialog-confirm" type="button" class="danger">Confirm</button>
        </div>
      </div>
    </div>`,
  );
}

function renderSummaryPage(): string {
  return renderLayout(
    'Summary',
    'summary',
    `<h1>Category Summary</h1>
    <p id="remaining-counter" class="counter" role="status" aria-live="polite"></p>
    <section aria-label="Category breakdown" class="card">
      <table id="summary-table" aria-label="Category summary">
        <thead>
          <tr>
            <th>Category</th>
            <th>To buy</th>
            <th>Bought</th>
            <th>Remaining units</th>
          </tr>
        </thead>
        <tbody id="summary-body"></tbody>
      </table>
    </section>`,
  );
}

function renderNotFoundPage(): string {
  return renderLayout(
    'Not Found',
    'none',
    `<h1>Page not found</h1><p><a href="/">Shopping List</a></p>`,
  );
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, app: 'tasklist' }));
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

  const session = getOrCreateSession(req);
  const headers: Record<string, string> = {
    'Content-Type': 'text/html; charset=utf-8',
  };
  if (session.isNew) {
    headers['Set-Cookie'] = `${COOKIE_NAME}=${session.id}; Path=/; HttpOnly; SameSite=Lax`;
  }

  if (req.method === 'GET' && pathname === '/') {
    res.writeHead(200, headers);
    res.end(renderListPage());
    return;
  }

  if (req.method === 'GET' && pathname === '/summary') {
    res.writeHead(200, headers);
    res.end(renderSummaryPage());
    return;
  }

  res.writeHead(404, headers);
  res.end(renderNotFoundPage());
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    process.stdout.write(`READY ${addr.port}\n`);
  }
});
