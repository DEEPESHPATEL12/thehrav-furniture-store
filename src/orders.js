import { transaction, query } from './db.js';
import { HttpError } from './errors.js';
import { financialYear, splitLine, STATES, totalsFor } from './billing.js';

const MAX_ORDER = 1_000_000_000; // ₹1 crore in paise, safely inside a Postgres INTEGER
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanItems(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Your bag is empty.');
  if (items.length > 50) throw new HttpError(400, 'A single order can hold up to 50 different products.');
  const seen = new Map();
  for (const item of items) {
    const id = item?.productId;
    const quantity = item?.quantity;
    if (!Number.isInteger(id) || id < 1 || id > 2147483647 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || seen.has(id)) {
      throw new HttpError(400, 'Something in your bag is not valid. Quantities must be between 1 and 10.');
    }
    seen.set(id, quantity);
  }
  return seen;
}

function buildLines(products, wanted) {
  return products.map((p) => {
    const quantity = wanted.get(p.id);
    return { ...p, quantity, ...splitLine(p.price, quantity, p.gst_rate) };
  });
}

export async function quote(items, state) {
  const wanted = cleanItems(items);
  const { rows } = await query(
    `SELECT id, slug, name, image, hsn_code, gst_rate, price, stock FROM products
     WHERE id = ANY($1) AND active ORDER BY id`, [[...wanted.keys()]]);
  const lines = buildLines(rows, wanted);
  return {
    lines,
    unavailable: [...wanted.keys()].filter((id) => !rows.some((p) => p.id === id)),
    ...totalsFor(lines, state),
  };
}

export function cleanAddress(body = {}) {
  const text = (key) => String(body[key] ?? '').trim();
  const address = {
    name: text('name'), phone: text('phone').replace(/[\s-]/g, '').replace(/^\+91/, ''),
    address: text('address'), city: text('city'), state: text('state'), pincode: text('pincode'),
  };
  const errors = {};
  if (address.name.length < 2 || address.name.length > 80) errors.name = 'Enter the full name of the person receiving the order.';
  if (!/^[6-9]\d{9}$/.test(address.phone)) errors.phone = 'Enter a 10-digit Indian mobile number.';
  if (address.address.length < 8 || address.address.length > 300) errors.address = 'Enter the house number, street and area.';
  if (address.city.length < 2 || address.city.length > 80) errors.city = 'Enter the city or town.';
  if (!STATES.includes(address.state)) errors.state = 'Choose a state from the list.';
  if (!/^[1-9]\d{5}$/.test(address.pincode)) errors.pincode = 'Enter a 6-digit PIN code.';
  if (Object.keys(errors).length) throw new HttpError(422, 'Please check the delivery details.', errors);
  return address;
}

export async function placeOrder(user, { items, address: rawAddress, expectedTotal, idempotencyKey }) {
  const wanted = cleanItems(items);
  const address = cleanAddress(rawAddress);
  if (!UUID.test(idempotencyKey ?? '')) throw new HttpError(400, 'The order request is missing its unique key.');

  return transaction(async (db) => {
    // Serialises double clicks: the second request waits, then finds the first order.
    await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    const repeat = await db.query(
      'SELECT order_no FROM orders WHERE user_id = $1 AND idempotency_key = $2', [user.id, idempotencyKey]);
    if (repeat.rows[0]) return repeat.rows[0].order_no;

    // Locking in id order stops two checkouts overselling or deadlocking.
    const { rows } = await db.query(
      `SELECT id, name, image, hsn_code, gst_rate, price, stock FROM products
       WHERE id = ANY($1) AND active ORDER BY id FOR UPDATE`, [[...wanted.keys()]]);
    if (rows.length !== wanted.size) throw new HttpError(409, 'A product in your bag is no longer sold. Please review your bag.');
    const short = rows.find((p) => p.stock < wanted.get(p.id));
    if (short) {
      throw new HttpError(409, short.stock
        ? `Only ${short.stock} of ${short.name} left. Please update your bag.`
        : `${short.name} is out of stock. Please remove it from your bag.`);
    }

    const lines = buildLines(rows, wanted);
    const totals = totalsFor(lines, address.state);
    if (totals.total > MAX_ORDER) throw new HttpError(400, 'Orders above ₹1 crore need to be split. Please reduce the quantities.');
    if (totals.total !== expectedTotal) {
      throw new HttpError(409, 'A price changed while you were shopping. Please review the new total and try again.');
    }

    const { rows: [order] } = await db.query(
      `INSERT INTO orders (user_id, idempotency_key, ship_name, ship_phone, ship_address, ship_city,
         ship_state, ship_pincode, taxable, cgst, sgst, igst, total)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id, order_no`,
      [user.id, idempotencyKey, address.name, address.phone, address.address, address.city, address.state,
        address.pincode, totals.taxable, totals.cgst, totals.sgst, totals.igst, totals.total]);
    for (const l of lines) {
      await db.query(
        `INSERT INTO order_items (order_id, product_id, name, image, hsn_code, gst_rate, unit_price,
           quantity, taxable, tax, line_total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [order.id, l.id, l.name, l.image, l.hsn_code, l.gst_rate, l.price, l.quantity, l.taxable, l.tax, l.lineTotal]);
      await db.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [l.quantity, l.id]);
    }

    const fy = financialYear();
    const { rows: [counter] } = await db.query(
      `INSERT INTO invoice_counters (fy, last_no) VALUES ($1, 1)
       ON CONFLICT (fy) DO UPDATE SET last_no = invoice_counters.last_no + 1 RETURNING last_no`, [fy]);
    // GST invoice numbers may be at most 16 characters: "TH/26-27/00001".
    await db.query(
      'INSERT INTO invoices (invoice_no, fy, serial, order_id, total) VALUES ($1,$2,$3,$4,$5)',
      [`TH/${fy.slice(2)}/${String(counter.last_no).padStart(5, '0')}`, fy, counter.last_no, order.id, totals.total]);
    return order.order_no;
  });
}

export async function getOrder(orderNo, user) {
  const { rows: [order] } = await query(
    `SELECT o.*, i.invoice_no, i.status AS invoice_status, i.issued_at, u.email
     FROM orders o JOIN invoices i ON i.order_id = o.id JOIN users u ON u.id = o.user_id
     WHERE o.order_no = $1`, [orderNo]);
  // Same answer for "not yours" and "does not exist", so order numbers can't be probed.
  if (!order || (order.user_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'We could not find that order.');
  const { idempotency_key, user_id, ...safe } = order;
  const [items, transactions] = await Promise.all([
    query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [order.id]),
    query('SELECT type, method, amount, note, created_at FROM transactions WHERE order_id = $1 ORDER BY id', [order.id]),
  ]);
  return { ...safe, items: items.rows, transactions: transactions.rows };
}

async function lockOrder(db, orderNo) {
  const { rows: [order] } = await db.query(
    `SELECT o.*, i.id AS invoice_id FROM orders o JOIN invoices i ON i.order_id = o.id
     WHERE o.order_no = $1 FOR UPDATE OF o`, [orderNo]);
  if (!order) throw new HttpError(404, 'We could not find that order.');
  return order;
}

const restock = (db, orderId) => db.query(
  `UPDATE products p SET stock = p.stock + i.quantity FROM order_items i
   WHERE i.order_id = $1 AND i.product_id = p.id`, [orderId]);

const setOrder = (db, id, status, paymentStatus) => db.query(
  'UPDATE orders SET status = $2, payment_status = $3, updated_at = now() WHERE id = $1', [id, status, paymentStatus]);

const NEXT = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: ['returned'],
};

export function changeStatus(orderNo, status, actor) {
  return transaction(async (db) => {
    const order = await lockOrder(db, orderNo);
    const isAdmin = actor.role === 'admin';
    if (!isAdmin) {
      if (order.user_id !== actor.id) throw new HttpError(404, 'We could not find that order.');
      if (status !== 'cancelled' || order.status !== 'placed') {
        throw new HttpError(409, 'This order is already being prepared, so it can no longer be cancelled here.');
      }
    }
    if (!NEXT[order.status]?.includes(status)) {
      throw new HttpError(409, `An order that is ${order.status} cannot be marked ${status}.`);
    }

    let payment = order.payment_status;
    if (status === 'cancelled' || status === 'returned') {
      await restock(db, order.id);
      const wasPaid = payment === 'paid';
      if (wasPaid) {
        await db.query(
          `INSERT INTO transactions (order_id, invoice_id, type, amount, note, recorded_by)
           VALUES ($1,$2,'refund',$3,$4,$5)`,
          [order.id, order.invoice_id, order.total, `Order ${status}`, actor.id]);
      }
      payment = wasPaid ? 'refunded' : 'void';
      await db.query('UPDATE invoices SET status = $2 WHERE id = $1',
        [order.invoice_id, wasPaid ? 'refunded' : 'cancelled']);
    }
    await setOrder(db, order.id, status, payment);
  });
}

export function recordPayment(orderNo, note, admin) {
  return transaction(async (db) => {
    const order = await lockOrder(db, orderNo);
    if (order.payment_status !== 'pending') throw new HttpError(409, `This order's payment is already ${order.payment_status}.`);
    if (!['shipped', 'delivered'].includes(order.status)) {
      throw new HttpError(409, 'Cash is collected at the door, so ship the order before recording its payment.');
    }
    await db.query(
      `INSERT INTO transactions (order_id, invoice_id, type, amount, note, recorded_by)
       VALUES ($1,$2,'payment',$3,$4,$5)`,
      [order.id, order.invoice_id, order.total, String(note ?? '').trim().slice(0, 200), admin.id]);
    await setOrder(db, order.id, order.status, 'paid');
    await db.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [order.invoice_id]);
  });
}
