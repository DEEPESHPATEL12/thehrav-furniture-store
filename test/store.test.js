// Runs against TEST_DATABASE_URL, which is WIPED on every run. It never falls back to DATABASE_URL.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL to a throwaway database.');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const { app } = await import('../src/app.js');
const { pool, query } = await import('../src/db.js');
const { financialYear, splitLine } = await import('../src/billing.js');

let server, base, customer, other, admin, chair, bed;
const address = { name: 'Test Person', phone: '9876543210', address: '12 Example Road', city: 'Gwalior', state: 'Madhya Pradesh', pincode: '474001' };

function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    const type = res.headers.get('content-type') ?? '';
    return { status: res.status, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
}
const orderBody = (items, total, extra = {}) => ({ items, address, expectedTotal: total, idempotencyKey: crypto.randomUUID(), ...extra });
const stockOf = async (id) => (await query('SELECT stock FROM products WHERE id = $1', [id])).rows[0].stock;

before(async () => {
  await query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await query(await fs.readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const add = async (slug, price, gst, stock) => (await query(
    `INSERT INTO products (slug,name,room,hsn_code,gst_rate,price,mrp,stock) VALUES ($1,$1,'living','9401',$3,$2,$2,$4) RETURNING *`,
    [slug, price, gst, stock])).rows[0];
  chair = await add('chair', 1299900, 5, 10);
  bed = await add('bed', 6499900, 18, 5);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
  [customer, other, admin] = [client(), client(), client()];
  for (const [who, email] of [[customer, 'a@example.com'], [other, 'b@example.com'], [admin, 'c@example.com']]) {
    assert.equal((await who('POST', '/auth/register', { name: 'Person', email, password: 'long-enough' })).status, 201);
  }
  await query(`UPDATE users SET role = 'admin' WHERE email = 'c@example.com'`);
});
after(async () => { server.close(); await pool.end(); });

test('GST split always adds back up and is even', () => {
  for (const rate of [0, 5, 18, 40]) for (let p = 1; p < 3000; p += 7) {
    const l = splitLine(p, 3, rate);
    assert.equal(l.taxable + l.tax, l.lineTotal);
    assert.ok(l.tax >= 0 || rate === 0);
    assert.equal(Math.abs(l.tax % 2), 0);
  }
});
test('financial year changes on 1 April IST', () => {
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '2026-27');
  assert.equal(financialYear(new Date('2027-03-31T18:30:00Z')), '2027-28');
});

test('same-state orders use CGST+SGST, other states use IGST', async () => {
  const items = [{ productId: bed.id, quantity: 1 }];
  const local = (await customer('POST', '/cart/quote', { items, state: 'Madhya Pradesh' })).body;
  assert.ok(local.cgst > 0 && local.cgst === local.sgst && local.igst === 0);
  const far = (await customer('POST', '/cart/quote', { items, state: 'Kerala' })).body;
  assert.ok(far.igst === local.cgst * 2 && far.cgst === 0);
});

test('order, invoice, payment, return and refund', async () => {
  const total = chair.price * 2 + bed.price;
  const body = orderBody([{ productId: chair.id, quantity: 2 }, { productId: bed.id, quantity: 1 }], total);
  // Two identical clicks at once must create one order.
  const [one, two] = await Promise.all([customer('POST', '/orders', body), customer('POST', '/orders', body)]);
  assert.equal(one.status, 201);
  assert.equal(one.body.orderNo, two.body.orderNo);
  assert.equal(await stockOf(chair.id), 8);
  const path = `/orders/${one.body.orderNo}`;

  const pdf = await customer('GET', `${path}/invoice.pdf`);
  assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await other('GET', path)).status, 404);
  assert.equal((await other('GET', `${path}/invoice.pdf`)).status, 404);
  assert.equal((await other('POST', `${path}/cancel`)).status, 404);

  assert.equal((await admin('POST', `/admin${path}/payment`)).status, 409, 'no cash before shipping');
  for (const status of ['confirmed', 'shipped']) assert.equal((await admin('POST', `/admin${path}/status`, { status })).status, 200);
  assert.equal((await customer('POST', `${path}/cancel`)).status, 409);
  const paid = await Promise.all([admin('POST', `/admin${path}/payment`), admin('POST', `/admin${path}/payment`)]);
  assert.deepEqual(paid.map((r) => r.status).sort(), [200, 409], 'payment recorded once');
  await admin('POST', `/admin${path}/status`, { status: 'delivered' });
  const done = (await admin('POST', `/admin${path}/status`, { status: 'returned' })).body.order;
  assert.equal(done.payment_status, 'refunded');
  assert.equal(done.transactions.length, 2);
  assert.equal(await stockOf(chair.id), 10);
});

test('concurrent checkouts cannot oversell', async () => {
  const last = (await query(`INSERT INTO products (slug,name,room,hsn_code,gst_rate,price,mrp,stock)
    VALUES ('last','last','living','9401',18,500000,500000,1) RETURNING *`)).rows[0];
  const items = [{ productId: last.id, quantity: 1 }];
  const results = await Promise.all([customer, other].map((c) => c('POST', '/orders', orderBody(items, last.price))));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await stockOf(last.id), 0);
});

test('bad orders are refused', async () => {
  const items = [{ productId: chair.id, quantity: 1 }];
  assert.equal((await client()('POST', '/orders', orderBody(items, chair.price))).status, 401);
  assert.equal((await customer('POST', '/orders', orderBody(items, 100))).status, 409);
  assert.equal((await customer('POST', '/orders', orderBody([{ productId: chair.id, quantity: -1 }], chair.price))).status, 400);
  const bad = await customer('POST', '/orders', { ...orderBody(items, chair.price), address: { ...address, pincode: '12' } });
  assert.equal(bad.status, 422);
  assert.ok(bad.body.fields.pincode);
});

test('customer can cancel a new order', async () => {
  const before = await stockOf(chair.id);
  const { body } = await customer('POST', '/orders', orderBody([{ productId: chair.id, quantity: 1 }], chair.price));
  const cancelled = await customer('POST', `/orders/${body.orderNo}/cancel`);
  assert.equal(cancelled.body.order.invoice_status, 'cancelled');
  assert.equal(await stockOf(chair.id), before);
});

test('admin routes reject customers, and product edits detect stale stock', async () => {
  for (const path of ['/admin/summary', '/admin/orders', '/admin/products']) assert.equal((await customer('GET', path)).status, 403);
  const current = (await query('SELECT * FROM products WHERE id = $1', [chair.id])).rows[0];
  assert.equal((await admin('PUT', `/admin/products/${chair.id}`, { ...current, seen_stock: current.stock + 1 })).status, 409);
  assert.equal((await admin('PUT', `/admin/products/${chair.id}`, { ...current, stock: 20, seen_stock: current.stock })).status, 200);
});

test('ledger is append-only and integrity checks pass, then catch tampering', async () => {
  await assert.rejects(query('DELETE FROM transactions'), /append-only/);
  assert.ok((await admin('GET', '/admin/integrity')).body.checks.every((c) => c.ok));
  await query('UPDATE invoices SET total = total + 1 WHERE id = 1');
  assert.ok((await admin('GET', '/admin/integrity')).body.checks.some((c) => !c.ok));
});
