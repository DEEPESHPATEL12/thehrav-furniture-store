import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { requireUser, signIn, signOut } from '../auth.js';
import { changeStatus, getOrder, placeOrder, quote } from '../orders.js';
import { STATES } from '../billing.js';
import { invoicePdf } from '../invoice-pdf.js';

export const store = Router();
const FIELDS = 'id, slug, name, room, description, material, dimensions, image, gst_rate, price, mrp, stock, featured';
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 11);
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Please wait 15 minutes and try again.' },
});
const publicUser = ({ name, email, role }) => ({ name, email, role });

store.post('/auth/register', authLimit, async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const errors = {};
  if (name.length < 2 || name.length > 80) errors.name = 'Enter your name.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter an email address like name@example.com.';
  // bcrypt ignores everything after 72 bytes.
  if (password.length < 8 || Buffer.byteLength(password) > 72) errors.password = 'Use between 8 and 72 characters.';
  if (Object.keys(errors).length) throw new HttpError(422, 'Please check your details.', errors);
  const { rows: [user] } = await query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO NOTHING RETURNING *`, [name, email, await bcrypt.hash(password, 11)]);
  if (!user) throw new HttpError(422, 'That email already has an account.', { email: 'This email already has an account. Sign in instead.' });
  signIn(res, user);
  res.status(201).json({ user: publicUser(user) });
});

store.post('/auth/login', authLimit, async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const { rows: [user] } = await query('SELECT * FROM users WHERE email = $1', [email]);
  // Always run one comparison so timing does not reveal which emails exist.
  const ok = await bcrypt.compare(String(req.body?.password ?? ''), user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'That email and password do not match.');
  signIn(res, user);
  res.json({ user: publicUser(user) });
});

store.post('/auth/logout', (_req, res) => { signOut(res); res.json({ ok: true }); });
store.get('/auth/me', (req, res) => res.json({ user: req.user && publicUser(req.user) }));
store.get('/states', (_req, res) => res.json({ states: STATES }));

const SORTS = { featured: 'featured DESC, id', low: 'price, id', high: 'price DESC, id', name: 'name, id' };
store.get('/products', async (req, res) => {
  const { room, q, sort, featured } = req.query;
  const where = ['active'];
  const params = [];
  if (typeof room === 'string' && room) where.push(`room = $${params.push(room)}`);
  if (typeof q === 'string' && q.trim()) {
    const term = `%${q.trim().slice(0, 80).replace(/[\\%_]/g, '\\$&')}%`;
    const n = params.push(term);
    where.push(`(name ILIKE $${n} OR description ILIKE $${n} OR material ILIKE $${n})`);
  }
  if (featured === 'true') where.push('featured');
  const order = Object.hasOwn(SORTS, sort) ? SORTS[sort] : SORTS.featured;
  const { rows } = await query(`SELECT ${FIELDS} FROM products WHERE ${where.join(' AND ')} ORDER BY ${order}`, params);
  res.json({ products: rows });
});
store.get('/products/:slug', async (req, res) => {
  const { rows: [product] } = await query(`SELECT ${FIELDS} FROM products WHERE slug = $1 AND active`, [req.params.slug]);
  if (!product) throw new HttpError(404, 'We could not find that product.');
  const { rows: related } = await query(
    `SELECT ${FIELDS} FROM products WHERE active AND room = $1 AND id <> $2 ORDER BY featured DESC, id LIMIT 3`, [product.room, product.id]);
  res.json({ product, related });
});

store.post('/cart/quote', async (req, res) => res.json(await quote(req.body?.items, req.body?.state)));

store.use('/orders', requireUser);
store.post('/orders', async (req, res) => res.status(201).json({ orderNo: await placeOrder(req.user, req.body ?? {}) }));
store.get('/orders', async (req, res) => {
  const { rows } = await query(
    `SELECT o.order_no, o.status, o.payment_status, o.total, o.created_at, i.invoice_no,
       (SELECT json_agg(json_build_object('name', t.name, 'image', t.image, 'quantity', t.quantity) ORDER BY t.id)
        FROM order_items t WHERE t.order_id = o.id) AS items
     FROM orders o JOIN invoices i ON i.order_id = o.id
     WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [req.user.id]);
  res.json({ orders: rows });
});
store.get('/orders/:no', async (req, res) => res.json({ order: await getOrder(req.params.no, req.user) }));
store.post('/orders/:no/cancel', async (req, res) => {
  await changeStatus(req.params.no, 'cancelled', { ...req.user, role: 'customer' });
  res.json({ order: await getOrder(req.params.no, req.user) });
});
store.get('/orders/:no/invoice.pdf', async (req, res) => {
  const order = await getOrder(req.params.no, req.user);
  res.type('application/pdf');
  res.set('Content-Disposition', `inline; filename="${order.invoice_no.replaceAll('/', '-')}.pdf"`);
  invoicePdf(order).pipe(res);
});
