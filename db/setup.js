// Creates the tables, the admin login and the starter products. Safe to run again.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, query } from '../src/db.js';
import { products } from './products.js';

try {
  await query('SELECT 1');
} catch (err) {
  const reasons = {
    ENOTFOUND: 'The host name in DATABASE_URL does not exist. Copy the address again.',
    ECONNREFUSED: 'Nothing is answering at the address in DATABASE_URL. Check the host and port.',
    '28P01': 'The user name or password in DATABASE_URL is wrong.',
    '3D000': 'The database named in DATABASE_URL does not exist.',
  };
  console.error(`Could not connect to the database. ${reasons[err.code] ?? err.message}`);
  process.exit(1);
}

await query(await fs.readFile(new URL('./schema.sql', import.meta.url), 'utf8'));

for (const p of products) {
  const row = { ...p, price: p.price * 100, mrp: p.mrp * 100 };
  const keys = Object.keys(row);
  await query(
    `INSERT INTO products (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')})
     ON CONFLICT (slug) DO NOTHING`, Object.values(row));
}

const email = (process.env.ADMIN_EMAIL || 'admin@thehrav.example').toLowerCase();
const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
const { rowCount } = await query(
  `INSERT INTO users (name, email, password_hash, role) VALUES ('Store admin', $1, $2, 'admin')
   ON CONFLICT (email) DO NOTHING`, [email, await bcrypt.hash(password, 11)]);
console.log(`Database ready with ${products.length} starter products.`);
console.log(rowCount
  ? `Admin login: ${email}${process.env.ADMIN_PASSWORD ? ' (password from .env)' : ` / ${password}  <- save this, it is shown once`}`
  : `Admin login ${email} already exists.`);
await pool.end();
