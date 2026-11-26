import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const MAX_SESSIONS = 500;
const COOKIE_NAME = 'kedai_sid';
const FIXED_TODAY = '2026-11-25';
const MAX_ITEM_QTY = 20;
const FLAT15_MIN_SUBTOTAL_SEN = 6000;
const FLAT15_DISCOUNT_SEN = 1500;
const FREE_STANDARD_SHIPPING_MIN_SEN = 10000;
const STANDARD_SHIPPING_SEN = 800;
const EXPRESS_SHIPPING_SEN = 1800;

type Category = 'Drinks' | 'Pantry' | 'Home';
type ShippingMethod = 'standard' | 'express' | 'pickup';
type CouponCode = 'SAVE10' | 'FLAT15';

const CATEGORIES: readonly Category[] = ['Drinks', 'Pantry', 'Home'];
const SHIPPING_METHODS: readonly ShippingMethod[] = ['standard', 'express', 'pickup'];

interface Product {
  id: string;
  name: string;
  category: Category;
  priceSen: number;
}

interface CartItem {
  productId: string;
  qty: number;
}

interface OrderLine {
  productId: string;
  name: string;
  unitPriceSen: number;
  qty: number;
  lineTotalSen: number;
}

interface Order {
  id: string;
  num: number;
  date: string;
  customerName: string;
  deliveryAddress: string;
  items: OrderLine[];
  couponCode: CouponCode | null;
  shippingMethod: ShippingMethod;
  subtotalSen: number;
  discountSen: number;
  shippingSen: number;
  totalSen: number;
}

interface Session {
  nextOrderNum: number;
  cart: CartItem[];
  coupon: CouponCode | null;
  shipping: ShippingMethod;
  orders: Order[];
  flash: string;
  errorFlash: string;
}

const CATALOG: readonly Product[] = [
  { id: 'P01', name: 'Kopi O Tin', category: 'Drinks', priceSen: 1250 },
  { id: 'P02', name: 'Teh Tarik Pack', category: 'Drinks', priceSen: 1425 },
  { id: 'P03', name: 'Matcha Whisk Set', category: 'Drinks', priceSen: 4500 },
  { id: 'P04', name: 'Pandan Kaya Jar', category: 'Pantry', priceSen: 975 },
  { id: 'P05', name: 'Artisan Honey', category: 'Pantry', priceSen: 3575 },
  { id: 'P06', name: 'Sambal Chili Paste', category: 'Pantry', priceSen: 1150 },
  { id: 'P07', name: 'Ceramic Mug', category: 'Home', priceSen: 2400 },
  { id: 'P08', name: 'Bamboo Cutting Board', category: 'Home', priceSen: 5500 },
];

const PRODUCT_BY_ID = new Map<string, Product>(CATALOG.map((p) => [p.id, p]));

const SEED_ORDERS: readonly Order[] = [
  {
    id: 'ORD-1001',
    num: 1001,
    date: '2026-11-20',
    customerName: 'Nadia Rahman',
    deliveryAddress: '14 Jalan Ampang, 50450 Kuala Lumpur',
    items: [
      { productId: 'P01', name: 'Kopi O Tin', unitPriceSen: 1250, qty: 2, lineTotalSen: 2500 },
      { productId: 'P07', name: 'Ceramic Mug', unitPriceSen: 2400, qty: 1, lineTotalSen: 2400 },
    ],
    couponCode: null,
    shippingMethod: 'standard',
    subtotalSen: 4900,
    discountSen: 0,
    shippingSen: 800,
    totalSen: 5700,
  },
];

const sessions = new Map<string, Session>();

function createFreshSession(): Session {
  return {
    nextOrderNum: 1002,
    cart: [],
    coupon: null,
    shipping: 'standard',
    orders: SEED_ORDERS.map((o) => ({
      ...o,
      items: o.items.map((item) => ({ ...item })),
    })),
    flash: '',
    errorFlash: '',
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

function formatRM(sen: number): string {
  const abs = Math.abs(sen);
  const rm = Math.floor(abs / 100);
  const rem = abs % 100;
  const formatted = `RM ${rm}.${String(rem).padStart(2, '0')}`;
  return sen < 0 ? `-${formatted}` : formatted;
}

function formatDiscount(discountSen: number): string {
  return discountSen > 0 ? `-${formatRM(discountSen)}` : 'RM 0.00';
}

function shippingLabel(method: ShippingMethod): string {
  switch (method) {
    case 'standard':
      return 'Standard';
    case 'express':
      return 'Express';
    case 'pickup':
      return 'Store pickup';
  }
}

function shippingOptionLabel(method: ShippingMethod): string {
  switch (method) {
    case 'standard':
      return 'Standard (RM 8.00)';
    case 'express':
      return 'Express (RM 18.00)';
    case 'pickup':
      return 'Store pickup (RM 0.00)';
  }
}

function cartUnitCount(session: Session): number {
  let sum = 0;
  for (const item of session.cart) {
    sum += item.qty;
  }
  return sum;
}

function computeTotals(session: Session): {
  lines: OrderLine[];
  subtotalSen: number;
  discountSen: number;
  shippingSen: number;
  totalSen: number;
} {
  const lines: OrderLine[] = [];
  let subtotalSen = 0;
  for (const item of session.cart) {
    const product = PRODUCT_BY_ID.get(item.productId);
    if (!product) continue;
    const lineTotalSen = product.priceSen * item.qty;
    subtotalSen += lineTotalSen;
    lines.push({
      productId: product.id,
      name: product.name,
      unitPriceSen: product.priceSen,
      qty: item.qty,
      lineTotalSen,
    });
  }

  let discountSen = 0;
  if (session.coupon === 'SAVE10') {
    // 10% rounded half up to the nearest sen: floor((subtotalSen + 5) / 10)
    discountSen = Math.floor((subtotalSen + 5) / 10);
  } else if (session.coupon === 'FLAT15' && subtotalSen >= FLAT15_MIN_SUBTOTAL_SEN) {
    discountSen = Math.min(FLAT15_DISCOUNT_SEN, subtotalSen);
  }

  let shippingSen = 0;
  if (lines.length > 0) {
    if (session.shipping === 'standard') {
      shippingSen = subtotalSen >= FREE_STANDARD_SHIPPING_MIN_SEN ? 0 : STANDARD_SHIPPING_SEN;
    } else if (session.shipping === 'express') {
      shippingSen = EXPRESS_SHIPPING_SEN;
    } else {
      shippingSen = 0;
    }
  }

  const totalSen = Math.max(0, subtotalSen - discountSen + shippingSen);
  return { lines, subtotalSen, discountSen, shippingSen, totalSen };
}

function reconcileSessionCouponAndShipping(session: Session): void {
  if (session.cart.length === 0) {
    session.coupon = null;
    session.shipping = 'standard';
    return;
  }
  const { subtotalSen } = computeTotals(session);
  if (session.coupon === 'FLAT15' && subtotalSen < FLAT15_MIN_SUBTOTAL_SEN) {
    session.coupon = null;
  }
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

function renderLayout(title: string, session: Session, body: string): string {
  const count = cartUnitCount(session);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${esc(title)} — Kedai Kita</title>
  <link rel="stylesheet" href="/public/style.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">Kedai Kita</div>
    <nav aria-label="Main">
      <a href="/">Shop</a>
      <a href="/cart">Cart</a>
      <a href="/orders">Orders</a>
      <span class="cart-badge">Cart items: ${count}</span>
    </nav>
  </header>
  <main class="container">
    ${body}
  </main>
  <div id="confirm-backdrop" class="modal-backdrop" hidden>
    <div id="confirm-dialog" class="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <h2 id="dialog-title">Confirm remove</h2>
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

function renderCatalogPage(session: Session, query: URLSearchParams): string {
  const categoryFilter = query.get('category') || 'All';
  const search = (query.get('search') || '').trim();
  const needle = search.toLowerCase();

  const filtered = CATALOG.filter((p) => {
    if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
    if (needle && !p.name.toLowerCase().includes(needle)) return false;
    return true;
  });

  const categoryOptions = ['All', ...CATEGORIES]
    .map((c) => `<option value="${esc(c)}"${categoryFilter === c ? ' selected' : ''}>${esc(c)}</option>`)
    .join('');

  const rowsHtml = filtered
    .map(
      (p) => `<tr>
        <td>${esc(p.id)}</td>
        <td>${esc(p.name)}</td>
        <td>${esc(p.category)}</td>
        <td>${esc(formatRM(p.priceSen))}</td>
        <td>
          <form method="post" action="/cart/add" class="inline-form">
            <input type="hidden" name="productId" value="${esc(p.id)}">
            <button type="submit">Add to cart</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  const tableSection =
    filtered.length === 0
      ? `<p role="status">No products found</p>`
      : `<table aria-label="Products">
          <thead>
            <tr>
              <th>ID</th>
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

  return renderLayout(
    'Shop',
    session,
    `<h1>Shop</h1>
    <section class="card" aria-label="Filter products">
      <form method="get" action="/" class="controls-row">
        <div class="field">
          <label for="filter-search">Search</label>
          <input id="filter-search" name="search" type="text" value="${esc(search)}">
        </div>
        <div class="field">
          <label for="filter-category">Category</label>
          <select id="filter-category" name="category">${categoryOptions}</select>
        </div>
        <div class="field">
          <button type="submit">Apply filters</button>
        </div>
        <div class="field">
          <a href="/" class="btn-link">Clear filters</a>
        </div>
      </form>
    </section>
    <section class="card">
      ${tableSection}
    </section>`,
  );
}

interface CartPageOverrides {
  error?: string;
  couponInput?: string;
  customerName?: string;
  deliveryAddress?: string;
}

function renderCartPage(session: Session, overrides: CartPageOverrides = {}): string {
  const flash = session.flash;
  session.flash = '';
  const errorFlash = session.errorFlash;
  session.errorFlash = '';
  const error = overrides.error ?? errorFlash;

  const flashHtml = flash ? `<div class="notice" role="status">${esc(flash)}</div>` : '';
  const errHtml = error ? `<div class="alert" role="alert">${esc(error)}</div>` : '';

  const totals = computeTotals(session);

  if (totals.lines.length === 0) {
    return renderLayout(
      'Cart',
      session,
      `<h1>Cart</h1>
      ${flashHtml}
      ${errHtml}
      <section class="card">
        <p role="status">Your cart is empty</p>
        <p><a href="/" class="btn-link">Continue shopping</a></p>
      </section>`,
    );
  }

  const rowsHtml = totals.lines
    .map(
      (line) => `<tr>
        <td>${esc(line.name)}</td>
        <td>${esc(formatRM(line.unitPriceSen))}</td>
        <td>
          <form method="post" action="/cart/update" class="inline-form" novalidate>
            <input type="hidden" name="productId" value="${esc(line.productId)}">
            <label for="qty-${esc(line.productId)}" class="sr-only">Quantity for ${esc(line.name)}</label>
            <input id="qty-${esc(line.productId)}" name="qty" type="number" value="${line.qty}">
            <button type="submit">Update</button>
          </form>
        </td>
        <td>${esc(formatRM(line.lineTotalSen))}</td>
        <td>
          <form method="post" action="/cart/remove" class="inline-form">
            <input type="hidden" name="productId" value="${esc(line.productId)}">
            <button type="button" class="danger js-remove-btn" data-confirm-message="Remove ${esc(line.name)} from your cart?">Remove</button>
          </form>
        </td>
      </tr>`,
    )
    .join('');

  const couponInput = overrides.couponInput ?? '';
  const appliedCouponHtml = session.coupon
    ? `<div class="applied-coupon">
        <span>Applied coupon: ${esc(session.coupon)}</span>
        <form method="post" action="/cart/coupon/remove" class="inline-form">
          <button type="submit">Remove coupon</button>
        </form>
      </div>`
    : '';

  const shippingOptions = SHIPPING_METHODS.map(
    (m) =>
      `<option value="${esc(m)}"${session.shipping === m ? ' selected' : ''}>${esc(shippingOptionLabel(m))}</option>`,
  ).join('');

  const customerName = overrides.customerName ?? '';
  const deliveryAddress = overrides.deliveryAddress ?? '';

  return renderLayout(
    'Cart',
    session,
    `<h1>Cart</h1>
    ${flashHtml}
    ${errHtml}
    <section class="card">
      <table aria-label="Cart items">
        <thead>
          <tr>
            <th>Product</th>
            <th>Unit price</th>
            <th>Quantity</th>
            <th>Line total</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="form-actions">
        <a href="/" class="btn-link">Continue shopping</a>
      </div>
    </section>

    <section class="card" aria-label="Coupon">
      <h2>Coupon</h2>
      <form method="post" action="/cart/coupon" class="controls-row" novalidate>
        <div class="field">
          <label for="coupon-code">Coupon code</label>
          <input id="coupon-code" name="code" type="text" value="${esc(couponInput)}">
        </div>
        <div class="field">
          <button type="submit">Apply coupon</button>
        </div>
      </form>
      ${appliedCouponHtml}
    </section>

    <section class="card" aria-label="Shipping">
      <h2>Shipping</h2>
      <form method="post" action="/cart/shipping" class="controls-row" novalidate>
        <div class="field">
          <label for="shipping-method">Shipping method</label>
          <select id="shipping-method" name="shipping">${shippingOptions}</select>
        </div>
        <div class="field">
          <button type="submit">Update shipping</button>
        </div>
      </form>
    </section>

    <section class="card" aria-label="Order summary">
      <h2>Order summary</h2>
      <dl class="detail-grid">
        <dt>Subtotal</dt><dd>${esc(formatRM(totals.subtotalSen))}</dd>
        <dt>Discount</dt><dd>${esc(formatDiscount(totals.discountSen))}</dd>
        <dt>Shipping</dt><dd>${esc(formatRM(totals.shippingSen))}</dd>
        <dt class="total-row">Total</dt><dd class="total-row">${esc(formatRM(totals.totalSen))}</dd>
      </dl>
    </section>

    <section class="card" aria-label="Checkout">
      <h2>Checkout</h2>
      <form method="post" action="/checkout" novalidate>
        <div class="field">
          <label for="customer-name">Full name</label>
          <input id="customer-name" name="name" type="text" value="${esc(customerName)}">
        </div>
        <div class="field">
          <label for="customer-address">Delivery address</label>
          <textarea id="customer-address" name="address" rows="3">${esc(deliveryAddress)}</textarea>
        </div>
        <div class="form-actions">
          <button type="submit">Place order</button>
        </div>
      </form>
    </section>`,
  );
}

function renderOrdersPage(session: Session): string {
  const sorted = session.orders.slice().sort((a, b) => b.num - a.num);
  const rowsHtml = sorted
    .map((o) => {
      const totalUnits = o.items.reduce((acc, item) => acc + item.qty, 0);
      return `<tr>
        <td><a href="/orders/${esc(o.id)}">${esc(o.id)}</a></td>
        <td>${esc(o.date)}</td>
        <td>${esc(o.customerName)}</td>
        <td>${totalUnits}</td>
        <td>${esc(formatRM(o.totalSen))}</td>
      </tr>`;
    })
    .join('');

  return renderLayout(
    'Orders',
    session,
    `<h1>Order history</h1>
    <section class="card">
      <table aria-label="Order history">
        <thead>
          <tr>
            <th>Order</th>
            <th>Date</th>
            <th>Customer</th>
            <th>Items</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </section>`,
  );
}

function renderOrderDetailPage(session: Session, order: Order): string {
  const flash = session.flash;
  session.flash = '';
  const flashHtml = flash ? `<div class="notice" role="status">${esc(flash)}</div>` : '';

  const rowsHtml = order.items
    .map(
      (item) => `<tr>
        <td>${esc(item.name)}</td>
        <td>${esc(formatRM(item.unitPriceSen))}</td>
        <td>${item.qty}</td>
        <td>${esc(formatRM(item.lineTotalSen))}</td>
      </tr>`,
    )
    .join('');

  return renderLayout(
    `Order ${order.id}`,
    session,
    `<section class="card">
      ${flashHtml}
      <h1>Order ${esc(order.id)}</h1>
      <dl class="detail-grid">
        <dt>Order number</dt><dd>${esc(order.id)}</dd>
        <dt>Date</dt><dd>${esc(order.date)}</dd>
        <dt>Customer</dt><dd>${esc(order.customerName)}</dd>
        <dt>Delivery address</dt><dd>${esc(order.deliveryAddress)}</dd>
        <dt>Shipping method</dt><dd>${esc(shippingLabel(order.shippingMethod))}</dd>
        <dt>Coupon</dt><dd>${esc(order.couponCode ?? 'None')}</dd>
        <dt>Subtotal</dt><dd>${esc(formatRM(order.subtotalSen))}</dd>
        <dt>Discount</dt><dd>${esc(formatDiscount(order.discountSen))}</dd>
        <dt>Shipping</dt><dd>${esc(formatRM(order.shippingSen))}</dd>
        <dt class="total-row">Total</dt><dd class="total-row">${esc(formatRM(order.totalSen))}</dd>
      </dl>
    </section>
    <section class="card">
      <h2>Items</h2>
      <table aria-label="Order items">
        <thead>
          <tr>
            <th>Product</th>
            <th>Unit price</th>
            <th>Quantity</th>
            <th>Line total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="form-actions">
        <a href="/orders" class="btn-link">View order history</a>
        <a href="/" class="btn-link">Back to shop</a>
      </div>
    </section>`,
  );
}

function renderNotFoundPage(session: Session, heading: string): string {
  return renderLayout(
    heading,
    session,
    `<section class="card">
      <h1>${esc(heading)}</h1>
      <p><a href="/" class="btn-link">Back to shop</a></p>
    </section>`,
  );
}

function validateCheckout(nameRaw: string, addressRaw: string): string | null {
  const name = nameRaw.trim();
  const address = addressRaw.trim();
  if (!name) return 'Full name is required';
  if (name.length < 2) return 'Full name must be at least 2 characters';
  if (name.length > 80) return 'Full name must be 80 characters or fewer';
  if (!address) return 'Delivery address is required';
  if (address.length < 10) return 'Delivery address must be at least 10 characters';
  if (address.length > 200) return 'Delivery address must be 200 characters or fewer';
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, app: 'kedai' }));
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
    sendHtml(res, 200, renderCatalogPage(session, url.searchParams), sessionInfo);
    return;
  }

  if (req.method === 'GET' && pathname === '/cart') {
    sendHtml(res, 200, renderCartPage(session), sessionInfo);
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/add') {
    const body = await readFormBody(req);
    const productId = (body.get('productId') || '').trim();
    const product = PRODUCT_BY_ID.get(productId);
    if (!product) {
      redirect(res, '/');
      return;
    }
    const existing = session.cart.find((item) => item.productId === product.id);
    if (existing) {
      if (existing.qty >= MAX_ITEM_QTY) {
        session.errorFlash = `Maximum quantity is ${MAX_ITEM_QTY} per item`;
        redirect(res, '/cart');
        return;
      }
      existing.qty += 1;
    } else {
      session.cart.push({ productId: product.id, qty: 1 });
    }
    session.flash = `Added ${product.name} to cart`;
    redirect(res, '/cart');
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/update') {
    const body = await readFormBody(req);
    const productId = (body.get('productId') || '').trim();
    const rawQty = (body.get('qty') || '').trim();
    const item = session.cart.find((entry) => entry.productId === productId);
    if (!item) {
      redirect(res, '/cart');
      return;
    }
    if (!/^\d+$/.test(rawQty)) {
      sendHtml(
        res,
        200,
        renderCartPage(session, { error: 'Quantity must be an integer between 1 and 20' }),
        sessionInfo,
      );
      return;
    }
    const qty = Number.parseInt(rawQty, 10);
    if (qty < 1 || qty > MAX_ITEM_QTY) {
      sendHtml(
        res,
        200,
        renderCartPage(session, { error: 'Quantity must be an integer between 1 and 20' }),
        sessionInfo,
      );
      return;
    }
    item.qty = qty;
    reconcileSessionCouponAndShipping(session);
    session.flash = 'Cart updated';
    redirect(res, '/cart');
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/remove') {
    const body = await readFormBody(req);
    const productId = (body.get('productId') || '').trim();
    const idx = session.cart.findIndex((entry) => entry.productId === productId);
    if (idx === -1) {
      redirect(res, '/cart');
      return;
    }
    const product = PRODUCT_BY_ID.get(productId);
    session.cart.splice(idx, 1);
    reconcileSessionCouponAndShipping(session);
    session.flash = `Removed ${product?.name ?? productId} from cart`;
    redirect(res, '/cart');
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/coupon') {
    const body = await readFormBody(req);
    const rawCode = body.get('code') || '';
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      sendHtml(
        res,
        200,
        renderCartPage(session, { error: 'Coupon code is required', couponInput: rawCode }),
        sessionInfo,
      );
      return;
    }
    if (code === 'OLD2025') {
      sendHtml(
        res,
        200,
        renderCartPage(session, { error: 'Coupon OLD2025 has expired', couponInput: rawCode }),
        sessionInfo,
      );
      return;
    }
    if (code === 'SAVE10') {
      session.coupon = 'SAVE10';
      session.flash = 'Coupon SAVE10 applied';
      redirect(res, '/cart');
      return;
    }
    if (code === 'FLAT15') {
      const { subtotalSen } = computeTotals(session);
      if (subtotalSen < FLAT15_MIN_SUBTOTAL_SEN) {
        sendHtml(
          res,
          200,
          renderCartPage(session, {
            error: 'Coupon FLAT15 requires a minimum subtotal of RM 60.00',
            couponInput: rawCode,
          }),
          sessionInfo,
        );
        return;
      }
      session.coupon = 'FLAT15';
      session.flash = 'Coupon FLAT15 applied';
      redirect(res, '/cart');
      return;
    }
    sendHtml(
      res,
      200,
      renderCartPage(session, { error: 'Invalid coupon code', couponInput: rawCode }),
      sessionInfo,
    );
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/coupon/remove') {
    session.coupon = null;
    session.flash = 'Coupon removed';
    redirect(res, '/cart');
    return;
  }

  if (req.method === 'POST' && pathname === '/cart/shipping') {
    const body = await readFormBody(req);
    const raw = (body.get('shipping') || '').trim();
    if ((SHIPPING_METHODS as readonly string[]).includes(raw)) {
      session.shipping = raw as ShippingMethod;
      session.flash = 'Shipping updated';
    }
    redirect(res, '/cart');
    return;
  }

  if (req.method === 'POST' && pathname === '/checkout') {
    const body = await readFormBody(req);
    const name = body.get('name') || '';
    const address = body.get('address') || '';
    if (session.cart.length === 0) {
      sendHtml(res, 200, renderCartPage(session, { error: 'Your cart is empty' }), sessionInfo);
      return;
    }
    const error = validateCheckout(name, address);
    if (error) {
      sendHtml(
        res,
        200,
        renderCartPage(session, { error, customerName: name, deliveryAddress: address }),
        sessionInfo,
      );
      return;
    }
    reconcileSessionCouponAndShipping(session);
    const totals = computeTotals(session);
    const num = session.nextOrderNum++;
    const id = `ORD-${num}`;
    session.orders.push({
      id,
      num,
      date: FIXED_TODAY,
      customerName: name.trim(),
      deliveryAddress: address.trim(),
      items: totals.lines,
      couponCode: session.coupon,
      shippingMethod: session.shipping,
      subtotalSen: totals.subtotalSen,
      discountSen: totals.discountSen,
      shippingSen: totals.shippingSen,
      totalSen: totals.totalSen,
    });
    session.cart = [];
    session.coupon = null;
    session.shipping = 'standard';
    session.flash = `Order placed: ${id}`;
    redirect(res, `/orders/${id}`);
    return;
  }

  if (req.method === 'GET' && pathname === '/orders') {
    sendHtml(res, 200, renderOrdersPage(session), sessionInfo);
    return;
  }

  const orderMatch = /^\/orders\/(ORD-\d+)$/.exec(pathname);
  if (req.method === 'GET' && orderMatch) {
    const order = session.orders.find((o) => o.id === orderMatch[1]);
    if (!order) {
      sendHtml(res, 404, renderNotFoundPage(session, 'Order not found'), sessionInfo);
      return;
    }
    sendHtml(res, 200, renderOrderDetailPage(session, order), sessionInfo);
    return;
  }

  sendHtml(res, 404, renderNotFoundPage(session, 'Order not found'), sessionInfo);
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    process.stdout.write(`READY ${addr.port}\n`);
  }
});
