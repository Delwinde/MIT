import { Pool, types, type PoolClient, type QueryResultRow } from "pg";
import bcrypt from "bcryptjs";
import { databaseUrl, defaults } from "./env";
import { SCHEMA_SQL } from "./schema";

// Return numbers as JS numbers, and dates as plain strings (no timezone shifts).
types.setTypeParser(20, (v) => Number(v)); // int8
types.setTypeParser(1700, (v) => parseFloat(v)); // numeric
types.setTypeParser(1082, (v) => v); // date

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("No database connection string found. Set DATABASE_URL.");
    this.name = "DatabaseNotConfiguredError";
  }
}

type Globals = typeof globalThis & {
  __mtPool?: Pool;
  __mtReady?: Promise<void>;
};
const g = globalThis as Globals;

function sslFor(url: string) {
  if (/[?&]sslmode=/.test(url)) return undefined; // let the URL decide
  if (/@(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url)) return false;
  return { rejectUnauthorized: false };
}

export function getPool(): Pool {
  if (g.__mtPool) return g.__mtPool;
  const url = databaseUrl();
  if (!url) throw new DatabaseNotConfiguredError();
  const ssl = sslFor(url);
  g.__mtPool = new Pool({
    connectionString: url,
    ...(ssl === undefined ? {} : { ssl }),
    max: Number(process.env.DB_POOL_MAX ?? 4),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
  });
  g.__mtPool.on("error", () => {
    /* idle client errors are recovered by the pool */
  });
  return g.__mtPool;
}

export async function closePool() {
  if (g.__mtPool) {
    await g.__mtPool.end();
    g.__mtPool = undefined;
    g.__mtReady = undefined;
  }
}

async function runSetup() {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(727001)");
    try {
      await client.query(SCHEMA_SQL);
      await seed(client);
    } finally {
      await client.query("SELECT pg_advisory_unlock(727001)");
    }
  } finally {
    client.release();
  }
}

/** Creates tables and starter rows once per server instance. */
export function ensureReady(): Promise<void> {
  if (!g.__mtReady) {
    g.__mtReady = runSetup().catch((err) => {
      g.__mtReady = undefined; // retry on the next request
      throw err;
    });
  }
  return g.__mtReady;
}

export async function q<T extends QueryResultRow = Record<string, any>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureReady();
  const res = await getPool().query<T>(text, params as any[]);
  return res.rows;
}

export async function q1<T extends QueryResultRow = Record<string, any>>(
  text: string,
  params: unknown[] = [],
): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ensureReady();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* connection already gone */
    }
    throw err;
  } finally {
    client.release();
  }
}

// ───────────────────────────── seeding ─────────────────────────────

async function seed(c: PoolClient) {
  const settings: Record<string, string> = {
    shop_name: defaults.shopName,
    currency: defaults.currency,
    timezone: defaults.timezone,
    tax_rate: String(defaults.taxRate),
    prices_include_tax: "false",
    receipt_footer: "Thank you for shopping with us!",
    max_cashier_discount: "10",
    warranty_note: "",
  };
  for (const [k, v] of Object.entries(settings)) {
    await c.query("INSERT INTO settings(key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING", [k, v]);
  }

  const wantDemo = /^(1|true|yes)$/i.test(process.env.SEED_DEMO_DATA ?? "");
  const hasBranch = (await c.query("SELECT 1 FROM branches LIMIT 1")).rowCount;
  if (!hasBranch) {
    await c.query("INSERT INTO branches(name, code) VALUES ('Main Branch','MAIN')");
    if (wantDemo) {
      await c.query(
        "INSERT INTO branches(name, code, address, phone) VALUES ('Downtown Branch','DTWN','12 Market Street','')",
      );
    }
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const hasUser = (await c.query("SELECT 1 FROM users LIMIT 1")).rowCount;
  if (!hasUser && email && password) {
    if (password.length < 8) {
      console.warn("[setup] ADMIN_PASSWORD is shorter than 8 characters; admin was not created.");
    } else {
      const hash = await bcrypt.hash(password, 10);
      await c.query(
        "INSERT INTO users(name, email, password_hash, role) VALUES ($1,$2,$3,'admin') ON CONFLICT DO NOTHING",
        [process.env.ADMIN_NAME?.trim() || "Administrator", email, hash],
      );
      console.log(`[setup] Created administrator ${email}`);
    }
  }

  if (wantDemo) await seedDemo(c);
}

const DEMO: Array<[string, string, string, string, number, number, number]> = [
  // name, brand, category, sku, cost, price, reorder
  ["HP 15s Core i5 8GB / 512GB SSD", "HP", "Laptops", "HP-15S-I5", 520, 649, 2],
  ["Dell Inspiron 15 Ryzen 5 16GB / 512GB", "Dell", "Laptops", "DL-INS15-R5", 560, 699, 2],
  ["Lenovo IdeaPad Slim 3 Core i3 8GB / 256GB", "Lenovo", "Laptops", "LN-IP3-I3", 380, 479, 2],
  ["Acer Aspire 5 Core i7 16GB / 1TB", "Acer", "Laptops", "AC-AS5-I7", 690, 859, 2],
  ["Wireless Mouse 2.4GHz", "Logitech", "Accessories", "ACC-MOUSE", 6, 14, 10],
  ["USB Keyboard Slim", "Generic", "Accessories", "ACC-KEYB", 8, 18, 8],
  ["Laptop Backpack 15.6\"", "Generic", "Accessories", "ACC-BAG", 11, 24, 5],
  ["65W USB-C Laptop Charger", "Generic", "Accessories", "ACC-CHG65", 12, 29, 6],
  ["USB-C to HDMI Converter", "Generic", "Converters & Adapters", "CNV-USBC-HDMI", 5, 15, 10],
  ["USB-C Hub 7-in-1", "Generic", "Converters & Adapters", "CNV-HUB7", 17, 39, 6],
  ["VGA to HDMI Converter", "Generic", "Converters & Adapters", "CNV-VGA-HDMI", 7, 18, 6],
  ["SSD 512GB SATA", "Samsung", "Storage", "STO-SSD512", 32, 59, 5],
  ["DDR4 8GB Laptop RAM", "Kingston", "Parts & Components", "PRT-RAM8", 18, 36, 5],
  ["Laptop Battery (universal, select model)", "Generic", "Parts & Components", "PRT-BATT", 22, 55, 4],
  ["WiFi Router AC1200", "TP-Link", "Networking", "NET-AC1200", 19, 39, 4],
  ["Flash Drive 64GB", "SanDisk", "Storage", "STO-FD64", 4, 10, 12],
];

async function seedDemo(c: PoolClient) {
  const has = (await c.query("SELECT 1 FROM products LIMIT 1")).rowCount;
  if (has) return;
  const branches = (await c.query("SELECT id FROM branches ORDER BY id")).rows as { id: number }[];
  for (const [name, brand, category, sku, cost, price, reorder] of DEMO) {
    const r = await c.query(
      "INSERT INTO products(name, brand, category, sku, cost, price, reorder_level) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
      [name, brand, category, sku, cost, price, reorder],
    );
    const pid = r.rows[0].id as number;
    for (const b of branches) {
      const qty = category === "Laptops" ? 3 + ((pid + b.id) % 4) : 8 + ((pid * 3 + b.id) % 20);
      await c.query("INSERT INTO stock(product_id, branch_id, qty) VALUES ($1,$2,$3)", [pid, b.id, qty]);
      await c.query(
        "INSERT INTO stock_moves(product_id, branch_id, delta, reason, note) VALUES ($1,$2,$3,'receive','Opening stock')",
        [pid, b.id, qty],
      );
    }
  }
}
