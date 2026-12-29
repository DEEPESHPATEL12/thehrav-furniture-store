import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { loadUser } from './auth.js';
import { store } from './routes/store.js';
import { admin } from './routes/admin.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
export const app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'https:'], 'upgrade-insecure-requests': null } },
}));
app.use('/api', express.json({ limit: '50kb' }), cookieParser(), loadUser, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/admin', admin);
app.use('/api', store);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

app.use(express.static(PUBLIC, { extensions: ['html'] }));
app.use((_req, res) => res.status(404).sendFile('404.html', { root: PUBLIC }));

app.use((err, _req, res, _next) => {
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return res.end();
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message,
    fields: err.fields,
  });
});
