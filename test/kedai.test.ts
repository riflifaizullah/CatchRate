import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { startApp } from '../src/serve.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const KEDAI_DIR = path.join(ROOT, 'apps', 'kedai');

class CookieJar {
  cookie = '';

  capture(res: Response): void {
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0].trim();
    }
  }

  async get(baseUrl: string, pathname: string): Promise<{ status: number; body: string; setCookie: string | null }> {
    const headers: Record<string, string> = {};
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(`${baseUrl}${pathname}`, { headers, redirect: 'manual' });
    const setCookie = res.headers.get('set-cookie');
    this.capture(res);
    return { status: res.status, body: await res.text(), setCookie };
  }

  async postForm(
    baseUrl: string,
    pathname: string,
    fields: Record<string, string>,
  ): Promise<{ status: number; location: string | null; body: string; setCookie: string | null }> {
    const headers: Record<string, string> = {
      'content-type': 'application/x-www-form-urlencoded',
    };
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(`${baseUrl}${pathname}`, {
      method: 'POST',
      headers,
      body: new URLSearchParams(fields).toString(),
      redirect: 'manual',
    });
    const setCookie = res.headers.get('set-cookie');
    this.capture(res);
    return {
      status: res.status,
      location: res.headers.get('location'),
      body: await res.text(),
      setCookie,
    };
  }
}

function extractSummaryTotals(html: string): {
  subtotal: string;
  discount: string;
  shipping: string;
  total: string;
} {
  const pick = (label: string): string => {
    const re = new RegExp(`<dt[^>]*>${label}</dt><dd[^>]*>([^<]+)</dd>`);
    const m = re.exec(html);
    assert.ok(m, `Missing summary field "${label}" in HTML`);
    return m[1];
  };
  return {
    subtotal: pick('Subtotal'),
    discount: pick('Discount'),
    shipping: pick('Shipping'),
    total: pick('Total'),
  };
}

test('kedai READY, /health, and session cookie set on HTML responses only', async () => {
  const app = await startApp(KEDAI_DIR);
  try {
    assert.ok(app.port > 0 && app.port <= 65535);
    assert.equal(await app.healthCheck(), true);

    const healthRes = await fetch(`${app.url}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('set-cookie'), null);
    assert.deepEqual(await healthRes.json(), { ok: true, app: 'kedai' });

    const cssRes = await fetch(`${app.url}/public/style.css`);
    assert.equal(cssRes.status, 200);
    assert.equal(cssRes.headers.get('set-cookie'), null);

    const jar = new CookieJar();
    const first = await jar.get(app.url, '/');
    assert.equal(first.status, 200);
    assert.match(first.setCookie ?? '', /^kedai_sid=[a-f0-9]+;/);

    const second = await jar.get(app.url, '/');
    assert.equal(second.status, 200);
    assert.equal(second.setCookie, null);
  } finally {
    await app.stop();
  }
});

test('kedai isolates cart and order state between two cookie jars', async () => {
  const app = await startApp(KEDAI_DIR);
  try {
    const jarA = new CookieJar();
    const jarB = new CookieJar();

    await jarA.get(app.url, '/');
    await jarB.get(app.url, '/');
    assert.notEqual(jarA.cookie, jarB.cookie);

    const addA = await jarA.postForm(app.url, '/cart/add', { productId: 'P01' });
    assert.equal(addA.status, 303);
    assert.equal(addA.location, '/cart');

    const cartA = await jarA.get(app.url, '/cart');
    assert.match(cartA.body, /Kopi O Tin/);
    assert.match(cartA.body, /Cart items: 1/);

    const cartB = await jarB.get(app.url, '/cart');
    assert.match(cartB.body, /Your cart is empty/);
    assert.match(cartB.body, /Cart items: 0/);

    const checkoutA = await jarA.postForm(app.url, '/checkout', {
      name: 'Farah Aziz',
      address: '22 Jalan Tun Razak, 50400 Kuala Lumpur',
    });
    assert.equal(checkoutA.status, 303);
    assert.equal(checkoutA.location, '/orders/ORD-1002');

    const ordersA = await jarA.get(app.url, '/orders');
    assert.match(ordersA.body, /ORD-1002/);
    assert.match(ordersA.body, /ORD-1001/);

    const ordersB = await jarB.get(app.url, '/orders');
    assert.doesNotMatch(ordersB.body, /ORD-1002/);
    assert.match(ordersB.body, /ORD-1001/);

    const missingInB = await jarB.get(app.url, '/orders/ORD-1002');
    assert.equal(missingInB.status, 404);
  } finally {
    await app.stop();
  }
});

test('kedai coupon and total arithmetic matches SPEC.md cases', async () => {
  const app = await startApp(KEDAI_DIR);
  try {
    // Case 1: 1 x Kopi O Tin (RM 12.50) + 1 x Artisan Honey (RM 35.75) + SAVE10 (half-up rounding) + Standard shipping
    // Subtotal RM 48.25, Discount 10% = 4.825 -> -RM 4.83, Shipping RM 8.00, Total RM 51.42
    const jar1 = new CookieJar();
    await jar1.get(app.url, '/');
    await jar1.postForm(app.url, '/cart/add', { productId: 'P01' });
    await jar1.postForm(app.url, '/cart/add', { productId: 'P05' });
    const c1 = await jar1.postForm(app.url, '/cart/coupon', { code: 'save10' });
    assert.equal(c1.status, 303);
    const page1 = await jar1.get(app.url, '/cart');
    assert.deepEqual(extractSummaryTotals(page1.body), {
      subtotal: 'RM 48.25',
      discount: '-RM 4.83',
      shipping: 'RM 8.00',
      total: 'RM 51.42',
    });

    // Case 2: 1 x Teh Tarik Pack (RM 14.25) + SAVE10 (1.425 -> -RM 1.43) + Express shipping (RM 18.00)
    // Subtotal RM 14.25, Discount -RM 1.43, Shipping RM 18.00, Total RM 30.82
    const jar2 = new CookieJar();
    await jar2.get(app.url, '/');
    await jar2.postForm(app.url, '/cart/add', { productId: 'P02' });
    await jar2.postForm(app.url, '/cart/coupon', { code: 'SAVE10' });
    await jar2.postForm(app.url, '/cart/shipping', { shipping: 'express' });
    const page2 = await jar2.get(app.url, '/cart');
    assert.deepEqual(extractSummaryTotals(page2.body), {
      subtotal: 'RM 14.25',
      discount: '-RM 1.43',
      shipping: 'RM 18.00',
      total: 'RM 30.82',
    });

    // Case 3: 2 x Bamboo Cutting Board (RM 110.00) + FLAT15 (-RM 15.00) + Standard shipping
    // Free standard shipping checks subtotal before discount (110.00 >= 100.00) -> Shipping RM 0.00, Total RM 95.00
    const jar3 = new CookieJar();
    await jar3.get(app.url, '/');
    await jar3.postForm(app.url, '/cart/add', { productId: 'P08' });
    await jar3.postForm(app.url, '/cart/update', { productId: 'P08', qty: '2' });
    const c3 = await jar3.postForm(app.url, '/cart/coupon', { code: 'FLAT15' });
    assert.equal(c3.status, 303);
    const page3 = await jar3.get(app.url, '/cart');
    assert.deepEqual(extractSummaryTotals(page3.body), {
      subtotal: 'RM 110.00',
      discount: '-RM 15.00',
      shipping: 'RM 0.00',
      total: 'RM 95.00',
    });

    // Case 4: Expired coupon OLD2025, FLAT15 minimum threshold rejection, and Store pickup (RM 0.00)
    const jar4 = new CookieJar();
    await jar4.get(app.url, '/');
    await jar4.postForm(app.url, '/cart/add', { productId: 'P08' }); // RM 55.00 < RM 60.00
    const expiredRes = await jar4.postForm(app.url, '/cart/coupon', { code: 'OLD2025' });
    assert.equal(expiredRes.status, 200);
    assert.match(expiredRes.body, /Coupon OLD2025 has expired/);

    const minRes = await jar4.postForm(app.url, '/cart/coupon', { code: 'FLAT15' });
    assert.equal(minRes.status, 200);
    assert.match(minRes.body, /Coupon FLAT15 requires a minimum subtotal of RM 60\.00/);

    await jar4.postForm(app.url, '/cart/shipping', { shipping: 'pickup' });
    const page4 = await jar4.get(app.url, '/cart');
    assert.deepEqual(extractSummaryTotals(page4.body), {
      subtotal: 'RM 55.00',
      discount: 'RM 0.00',
      shipping: 'RM 0.00',
      total: 'RM 55.00',
    });
  } finally {
    await app.stop();
  }
});
