import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { query } from './db.js';
import { HttpError } from './errors.js';

const production = process.env.NODE_ENV === 'production';
if (production && !process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production');
// Without a secret in development, logins simply reset when the server restarts.
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const DAYS = 7;
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };

export function signIn(res, user) {
  const token = jwt.sign({ sub: String(user.id) }, SECRET, { expiresIn: `${DAYS}d` });
  res.cookie('session', token, { ...cookieOptions, maxAge: DAYS * 86400 * 1000 });
}
export const signOut = (res) => res.clearCookie('session', cookieOptions);

export async function loadUser(req, _res, next) {
  req.user = null;
  const token = req.cookies.session;
  if (token) {
    let id;
    try {
      id = jwt.verify(token, SECRET, { algorithms: ['HS256'] }).sub;
    } catch { /* expired or invalid: treat as signed out */ }
    if (id) {
      const { rows } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [id]);
      req.user = rows[0] ?? null;
    }
  }
  next();
}

export function requireUser(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  next();
}
export function requireAdmin(req, _res, next) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  if (req.user.role !== 'admin') throw new HttpError(403, 'This page is for store admins only.');
  next();
}
