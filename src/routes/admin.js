import { Router } from 'express';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { requireAdmin } from '../auth.js';
import { changeStatus, getOrder, recordPayment } from '../orders.js';

export const admin = Router();
admin.use(requireAdmin);
const PAGE = 25;

async function page(req, sql, params = []) {
  const number = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 100000);
  const { rows } = await query(`${sql} LIMIT ${PAGE + 1} OFFSET ${(number - 1) * PAGE}`, params);
  return { rows: rows.slice(0, PAGE), page: number, hasMore: rows.length > PAGE };
}

admin.get('/summary', async (_req, res) => {
  const [totals, stock, days] = await Promise.all([
    query(`SELECT count(*) FILTER (WHERE status NOT IN ('cancelled','returned'))::int AS orders,
        count(*) FILTER (WHERE status IN ('placed','confirmed'))::int AS to_ship,
        coalesce(sum(total) FILTER (WHERE payment_status = 'paid'),0)::float8 AS collected,
        coalesce(sum(total) FILTER (WHERE payment_status = 'pending'),0)::float8 AS due,
        coalesce(sum(cgst+sgst+igst) FILTER (WHERE status NOT IN ('cancelled','returned')),0)::float8 AS gst
      FROM orders`),
    query('SELECT id, name, stock FROM products WHERE active AND stock <= 3 ORDER BY stock, name LIMIT 8'),
    query(`SELECT to_char(d, 'YYYY-MM-DD') AS day, coalesce(sum(o.total),0)::float8 AS total
      FROM generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - 13, (now() AT TIME ZONE 'Asia/Kolkata')::date, '1 day') d
      LEFT JOIN orders o ON (o.created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date AND o.status NOT IN ('cancelled','returned')
      GROUP BY d ORDER BY d`),
  ]);
  res.json({ ...totals.rows[0], lowStock: stock.rows, days: days.rows });
});

admin.get('/orders', async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  res.json(await page(req,
    `SELECT o.order_no, o.status, o.payment_status, o.total, o.created_at, o.ship_name, o.ship_city, i.invoice_no
     FROM orders o JOIN invoices i ON i.order_id = o.id WHERE ($1 = '' OR o.status = $1) ORDER BY o.id DESC`, [status]));
});
admin.post('/orders/:no/status', async (req, res) => {
  await changeStatus(req.params.no, req.body?.status, req.user);
  res.json({ order: await getOrder(req.params.no, req.user) });
});
admin.post('/orders/:no/payment', async (req, res) => {
  await recordPayment(req.params.no, req.body?.note, req.user);
  res.json({ order: await getOrder(req.params.no, req.user) });
});

admin.get('/invoices', async (req, res) => res.json(await page(req,
  `SELECT i.invoice_no, i.status, i.total, i.issued_at, o.order_no, o.ship_name, o.taxable, o.cgst, o.sgst, o.igst
   FROM invoices i JOIN orders o ON o.id = i.order_id ORDER BY i.id DESC`)));
admin.get('/transactions', async (req, res) => res.json(await page(req,
  `SELECT t.id, t.type, t.method, t.amount, t.note, t.created_at, o.order_no, i.invoice_no, u.name AS recorded_by
   FROM transactions t JOIN orders o ON o.id = t.order_id JOIN invoices i ON i.id = t.invoice_id
   JOIN users u ON u.id = t.recorded_by ORDER BY t.id DESC`)));

// Each query lists records that break a billing rule; zero rows means the check passes.
const CHECKS = [
  ['Order totals match their items', `SELECT o.order_no AS ref FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
    GROUP BY o.id HAVING o.total IS DISTINCT FROM sum(i.line_total) OR o.taxable IS DISTINCT FROM sum(i.taxable)`],
  ['Every order has an invoice for the same amount', `SELECT o.order_no AS ref FROM orders o LEFT JOIN invoices i ON i.order_id = o.id
    WHERE i.id IS NULL OR i.total <> o.total`],
  ['Invoice numbers have no gaps', `SELECT c.fy AS ref FROM invoice_counters c LEFT JOIN invoices i ON i.fy = c.fy
    GROUP BY c.fy, c.last_no HAVING count(i.id) <> c.last_no OR max(i.serial) IS DISTINCT FROM c.last_no`],
  ['Paid orders match the cash recorded', `SELECT o.order_no AS ref FROM orders o LEFT JOIN transactions t ON t.order_id = o.id
    GROUP BY o.id HAVING coalesce(sum(CASE t.type WHEN 'payment' THEN t.amount WHEN 'refund' THEN -t.amount END),0)
      <> CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END`],
  ['Invoice status agrees with payment status', `SELECT i.invoice_no AS ref FROM invoices i JOIN orders o ON o.id = i.order_id
    WHERE i.status <> CASE o.payment_status WHEN 'pending' THEN 'issued' WHEN 'void' THEN 'cancelled' ELSE o.payment_status END`],
];
admin.get('/integrity', async (_req, res) => {
  const checks = await Promise.all(CHECKS.map(async ([name, sql]) => {
    const { rows } = await query(sql);
    return { name, ok: !rows.length, count: rows.length, records: rows.slice(0, 20).map((r) => r.ref) };
  }));
  res.json({ checks });
});

admin.get('/products', async (_req, res) => {
  const { rows } = await query('SELECT * FROM products ORDER BY active DESC, room, name');
  res.json({ products: rows });
});

function cleanProduct(body = {}) {
  const text = (key) => String(body[key] ?? '').trim();
  const p = {
    name: text('name'), room: text('room'), description: text('description'), material: text('material'),
    dimensions: text('dimensions'), image: text('image'), hsn_code: text('hsn_code'),
    gst_rate: Number(body.gst_rate), price: Number(body.price), mrp: Number(body.mrp), stock: Number(body.stock),
    featured: body.featured === true, active: body.active !== false,
  };
  const errors = {};
  const MAX = 100000000; // ₹10 lakh in paise
  if (p.name.length < 2 || p.name.length > 120) errors.name = 'Enter a product name.';
  if (!['living', 'kitchen', 'bedroom', 'terrace'].includes(p.room)) errors.room = 'Choose a room.';
  if (p.image && !/^(\/images\/[\w./-]+|https:\/\/\S+)$/.test(p.image)) errors.image = 'Use a path like /images/chair.webp or an https:// link.';
  if (!/^\d{4,8}$/.test(p.hsn_code)) errors.hsn_code = 'Enter the 4 to 8 digit HSN code.';
  if (![0, 5, 18, 40].includes(p.gst_rate)) errors.gst_rate = 'Choose a GST rate.';
  if (!Number.isInteger(p.price) || p.price < 100 || p.price > MAX) errors.price = 'Enter a price between ₹1 and ₹10,00,000.';
  if (!Number.isInteger(p.mrp) || p.mrp < p.price || p.mrp > MAX) errors.mrp = 'MRP must be the same as the price or higher.';
  if (!Number.isInteger(p.stock) || p.stock < 0 || p.stock > 100000) errors.stock = 'Enter a whole number, 0 or more.';
  if (Object.keys(errors).length) throw new HttpError(422, 'Please check the product details.', errors);
  return p;
}
admin.post('/products', async (req, res) => {
  const p = cleanProduct(req.body);
  const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
  const keys = Object.keys(p);
  const { rows: [product] } = await query(
    `INSERT INTO products (${keys.join(',')}, slug) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}, $${keys.length + 1})
     ON CONFLICT (slug) DO NOTHING RETURNING *`, [...Object.values(p), slug]);
  if (!product) throw new HttpError(422, 'That name is taken.', { name: 'Another product already uses this name.' });
  res.status(201).json({ product });
});
admin.put('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new HttpError(404, 'We could not find that product.');
  const p = cleanProduct(req.body);
  // Stock may have moved since the form opened, so only overwrite the figure the admin actually saw.
  const seen = Number(req.body.seen_stock);
  const keys = Object.keys(p);
  const { rows: [product] } = await query(
    `UPDATE products SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')}
     WHERE id = $${keys.length + 1} AND stock = $${keys.length + 2} RETURNING *`,
    [...Object.values(p), id, Number.isInteger(seen) ? seen : -1]);
  if (!product) throw new HttpError(409, 'Stock changed while you were editing. Close this form, reopen the product and try again.');
  res.json({ product });
});
