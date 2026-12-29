-- All money is stored as whole paise (integers), never floats.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  room        TEXT NOT NULL CHECK (room IN ('living','kitchen','bedroom','terrace')),
  description TEXT NOT NULL DEFAULT '',
  material    TEXT NOT NULL DEFAULT '',
  dimensions  TEXT NOT NULL DEFAULT '',
  image       TEXT NOT NULL DEFAULT '',
  hsn_code    TEXT NOT NULL,
  gst_rate    INTEGER NOT NULL CHECK (gst_rate IN (0,5,18,40)),
  price       INTEGER NOT NULL CHECK (price > 0),
  mrp         INTEGER NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  featured    BOOLEAN NOT NULL DEFAULT false,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (mrp >= price)
);
CREATE INDEX IF NOT EXISTS products_room_idx ON products (room) WHERE active;

CREATE SEQUENCE IF NOT EXISTS order_no_seq START 100001;

CREATE TABLE IF NOT EXISTS orders (
  id              SERIAL PRIMARY KEY,
  order_no        TEXT NOT NULL UNIQUE DEFAULT 'TH-' || nextval('order_no_seq'),
  user_id         INTEGER NOT NULL REFERENCES users(id),
  idempotency_key UUID NOT NULL,
  status          TEXT NOT NULL DEFAULT 'placed'
                  CHECK (status IN ('placed','confirmed','shipped','delivered','cancelled','returned')),
  payment_status  TEXT NOT NULL DEFAULT 'pending'
                  CHECK (payment_status IN ('pending','paid','refunded','void')),
  ship_name       TEXT NOT NULL,
  ship_phone      TEXT NOT NULL,
  ship_address    TEXT NOT NULL,
  ship_city       TEXT NOT NULL,
  ship_state      TEXT NOT NULL,
  ship_pincode    TEXT NOT NULL CHECK (ship_pincode ~ '^[1-9][0-9]{5}$'),
  taxable         INTEGER NOT NULL,
  cgst            INTEGER NOT NULL,
  sgst            INTEGER NOT NULL,
  igst            INTEGER NOT NULL,
  total           INTEGER NOT NULL CHECK (total > 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CHECK (total = taxable + cgst + sgst + igst),
  CHECK (igst = 0 OR (cgst = 0 AND sgst = 0))
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);

-- Name, price and tax are copied in, so later product edits never change an old bill.
CREATE TABLE IF NOT EXISTS order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name       TEXT NOT NULL,
  image      TEXT NOT NULL,
  hsn_code   TEXT NOT NULL,
  gst_rate   INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity   INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  taxable    INTEGER NOT NULL,
  tax        INTEGER NOT NULL,
  line_total INTEGER NOT NULL,
  UNIQUE (order_id, product_id),
  CHECK (line_total = unit_price * quantity),
  CHECK (line_total = taxable + tax)
);

-- One row per financial year; locking it gives gap-free invoice numbers.
CREATE TABLE IF NOT EXISTS invoice_counters (
  fy      TEXT PRIMARY KEY,
  last_no INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id         SERIAL PRIMARY KEY,
  invoice_no TEXT NOT NULL UNIQUE,
  fy         TEXT NOT NULL,
  serial     INTEGER NOT NULL,
  order_id   INTEGER NOT NULL UNIQUE REFERENCES orders(id),
  status     TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','paid','cancelled','refunded')),
  total      INTEGER NOT NULL,
  issued_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (fy, serial)
);

CREATE TABLE IF NOT EXISTS transactions (
  id          SERIAL PRIMARY KEY,
  order_id    INTEGER NOT NULL REFERENCES orders(id),
  invoice_id  INTEGER NOT NULL REFERENCES invoices(id),
  type        TEXT NOT NULL CHECK (type IN ('payment','refund')),
  method      TEXT NOT NULL DEFAULT 'cod',
  amount      INTEGER NOT NULL CHECK (amount > 0),
  note        TEXT NOT NULL DEFAULT '',
  recorded_by INTEGER NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, type)
);
CREATE INDEX IF NOT EXISTS transactions_created_idx ON transactions (created_at DESC);

-- The ledger is append-only: a mistake is corrected with a refund, not an edit.
CREATE OR REPLACE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'transactions are append-only';
END $$;
CREATE OR REPLACE TRIGGER transactions_append_only
  BEFORE UPDATE OR DELETE ON transactions
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
