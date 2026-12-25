/** Idempotent schema. Safe to run on every cold start and every build. */
export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS branches (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  code        text NOT NULL UNIQUE,
  address     text NOT NULL DEFAULT '',
  phone       text NOT NULL DEFAULT '',
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id             int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           text NOT NULL,
  email          text NOT NULL,
  password_hash  text NOT NULL,
  role           text NOT NULL CHECK (role IN ('admin','manager','cashier')),
  branch_id      int REFERENCES branches(id) ON DELETE SET NULL,
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

CREATE TABLE IF NOT EXISTS products (
  id             int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name           text NOT NULL,
  brand          text NOT NULL DEFAULT '',
  category       text NOT NULL DEFAULT 'Other',
  sku            text NOT NULL DEFAULT '',
  barcode        text NOT NULL DEFAULT '',
  cost           numeric(12,2) NOT NULL DEFAULT 0,
  price          numeric(12,2) NOT NULL DEFAULT 0,
  reorder_level  int NOT NULL DEFAULT 3,
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_key ON products (lower(sku)) WHERE sku <> '';
CREATE UNIQUE INDEX IF NOT EXISTS products_barcode_key ON products (barcode) WHERE barcode <> '';

CREATE TABLE IF NOT EXISTS stock (
  product_id  int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  branch_id   int NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  qty         int NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (product_id, branch_id)
);

CREATE TABLE IF NOT EXISTS stock_moves (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id  int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  branch_id   int NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  delta       int NOT NULL,
  reason      text NOT NULL,
  ref_id      int,
  user_id     int REFERENCES users(id) ON DELETE SET NULL,
  note        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_moves_product_idx ON stock_moves (product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS customers (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  phone       text NOT NULL DEFAULT '',
  email       text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customers_phone_idx ON customers (phone);

CREATE TABLE IF NOT EXISTS sales (
  id              int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id       int NOT NULL REFERENCES branches(id),
  user_id         int REFERENCES users(id) ON DELETE SET NULL,
  customer_id     int REFERENCES customers(id) ON DELETE SET NULL,
  customer_name   text NOT NULL DEFAULT '',
  payment_method  text NOT NULL DEFAULT 'Cash',
  subtotal        numeric(12,2) NOT NULL DEFAULT 0,
  discount        numeric(12,2) NOT NULL DEFAULT 0,
  tax             numeric(12,2) NOT NULL DEFAULT 0,
  total           numeric(12,2) NOT NULL DEFAULT 0,
  tendered        numeric(12,2) NOT NULL DEFAULT 0,
  note            text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','voided')),
  voided_at       timestamptz,
  voided_by       int REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_created_idx ON sales (created_at DESC);
CREATE INDEX IF NOT EXISTS sales_branch_idx ON sales (branch_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sale_items (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sale_id     int NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id  int REFERENCES products(id) ON DELETE SET NULL,
  name        text NOT NULL,
  category    text NOT NULL DEFAULT '',
  qty         int NOT NULL CHECK (qty > 0),
  unit_price  numeric(12,2) NOT NULL,
  unit_cost   numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sale_items_sale_idx ON sale_items (sale_id);

CREATE TABLE IF NOT EXISTS repairs (
  id             int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id      int NOT NULL REFERENCES branches(id),
  customer_id    int REFERENCES customers(id) ON DELETE SET NULL,
  customer_name  text NOT NULL DEFAULT '',
  phone          text NOT NULL DEFAULT '',
  device         text NOT NULL DEFAULT '',
  serial         text NOT NULL DEFAULT '',
  issue          text NOT NULL DEFAULT '',
  status         text NOT NULL DEFAULT 'Received'
                 CHECK (status IN ('Received','Diagnosing','Awaiting parts','In repair','Ready','Collected')),
  estimate       numeric(12,2) NOT NULL DEFAULT 0,
  deposit        numeric(12,2) NOT NULL DEFAULT 0,
  final_cost     numeric(12,2) NOT NULL DEFAULT 0,
  parts_cost     numeric(12,2) NOT NULL DEFAULT 0,
  notes          text NOT NULL DEFAULT '',
  sale_id        int REFERENCES sales(id) ON DELETE SET NULL,
  created_by     int REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repairs_branch_idx ON repairs (branch_id, status);

CREATE TABLE IF NOT EXISTS transfers (
  id           int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id   int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  from_branch  int NOT NULL REFERENCES branches(id),
  to_branch    int NOT NULL REFERENCES branches(id),
  qty          int NOT NULL CHECK (qty > 0),
  user_id      int REFERENCES users(id) ON DELETE SET NULL,
  note         text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key    text PRIMARY KEY,
  value  text NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       text NOT NULL,
  ip          text NOT NULL DEFAULT '',
  ok          boolean NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_email_idx ON login_attempts (email, created_at DESC);
CREATE INDEX IF NOT EXISTS login_attempts_ip_idx ON login_attempts (ip, created_at DESC);
`;
