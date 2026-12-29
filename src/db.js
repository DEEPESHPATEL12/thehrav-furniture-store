import pg from 'pg';

// Hosts often offer the address as a full command (psql 'postgresql://...'), so keep only the address itself.
const databaseUrl = process.env.DATABASE_URL?.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0];
if (!databaseUrl) {
  console.error('DATABASE_URL is missing or is not a PostgreSQL address. It should start with postgresql://');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: databaseUrl,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
});
pool.on('error', (err) => console.error('Idle database connection failed:', err.message));

export const query = (text, params) => pool.query(text, params);

export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
