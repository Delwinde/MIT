import { q, q1 } from "./db";
import { todayIn } from "./format";

/** Optional branch filter: pass null for "all branches". */
const branchSql = (alias: string, idx: number, branchId: number | null) =>
  branchId == null ? "" : ` AND ${alias}.branch_id = $${idx}`;

export type Totals = { revenue: number; tax: number; cost: number; profit: number; count: number; avg: number };

/** Local-day boundaries, as timestamptz expressions. */
const startOf = (p: number, tz: number) => `(($${p}::date)::timestamp AT TIME ZONE $${tz})`;
const endOf = (p: number, tz: number) => `((($${p}::date + 1))::timestamp AT TIME ZONE $${tz})`;

export async function totals(from: string, to: string, tz: string, branchId: number | null): Promise<Totals> {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  const r = await q1<{ revenue: number; tax: number; cost: number; n: number }>(
    `SELECT coalesce(sum(s.total),0) AS revenue, coalesce(sum(s.tax),0) AS tax,
            coalesce(sum(c.cost),0) AS cost, count(*)::int AS n
     FROM sales s
     LEFT JOIN (SELECT sale_id, sum(qty*unit_cost) AS cost FROM sale_items GROUP BY sale_id) c ON c.sale_id = s.id
     WHERE s.status='completed' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}`,
    params,
  );
  const revenue = r?.revenue ?? 0;
  const cost = r?.cost ?? 0;
  const tax = r?.tax ?? 0;
  const count = r?.n ?? 0;
  return { revenue, tax, cost, profit: revenue - tax - cost, count, avg: count ? revenue / count : 0 };
}

export type DayPoint = { day: string; revenue: number; count: number };

export async function dailySeries(from: string, to: string, tz: string, branchId: number | null): Promise<DayPoint[]> {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  const rows = await q<{ d: string; revenue: number; n: number }>(
    `SELECT to_char((s.created_at AT TIME ZONE $3)::date, 'YYYY-MM-DD') AS d, sum(s.total) AS revenue, count(*)::int AS n
     FROM sales s
     WHERE s.status='completed' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}
     GROUP BY 1 ORDER BY 1`,
    params,
  );
  const map = new Map(rows.map((r) => [r.d, r]));
  const out: DayPoint[] = [];
  const end = new Date(to + "T00:00:00Z");
  for (let d = new Date(from + "T00:00:00Z"); d <= end; d = new Date(d.getTime() + 86_400_000)) {
    const key = d.toISOString().slice(0, 10);
    const r = map.get(key);
    out.push({ day: key, revenue: r?.revenue ?? 0, count: r?.n ?? 0 });
  }
  return out;
}

export async function topProducts(from: string, to: string, tz: string, branchId: number | null, limit = 6) {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  return q<{ name: string; qty: number; revenue: number }>(
    `SELECT i.name, sum(i.qty)::int AS qty, sum(i.qty*i.unit_price) AS revenue
     FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE s.status='completed' AND i.category <> 'Repair' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}
     GROUP BY i.name ORDER BY revenue DESC LIMIT ${Math.trunc(limit)}`,
    params,
  );
}

export async function byCategory(from: string, to: string, tz: string, branchId: number | null) {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  return q<{ category: string; qty: number; revenue: number }>(
    `SELECT coalesce(nullif(i.category,''),'Other') AS category, sum(i.qty)::int AS qty, sum(i.qty*i.unit_price) AS revenue
     FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE s.status='completed' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}
     GROUP BY 1 ORDER BY revenue DESC`,
    params,
  );
}

export async function byPayment(from: string, to: string, tz: string, branchId: number | null) {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  return q<{ method: string; revenue: number; n: number }>(
    `SELECT s.payment_method AS method, sum(s.total) AS revenue, count(*)::int AS n
     FROM sales s
     WHERE s.status='completed' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}
     GROUP BY 1 ORDER BY revenue DESC`,
    params,
  );
}

export async function byBranch(from: string, to: string, tz: string) {
  return q<{ id: number; name: string; code: string; revenue: number; n: number; profit: number }>(
    `SELECT b.id, b.name, b.code,
            coalesce(sum(s.total),0) AS revenue, count(s.id)::int AS n,
            coalesce(sum(s.total - s.tax - coalesce(c.cost,0)),0) AS profit
     FROM branches b
     LEFT JOIN sales s ON s.branch_id = b.id AND s.status='completed'
       AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}
     LEFT JOIN (SELECT sale_id, sum(qty*unit_cost) AS cost FROM sale_items GROUP BY sale_id) c ON c.sale_id = s.id
     WHERE b.active
     GROUP BY b.id, b.name, b.code ORDER BY revenue DESC`,
    [from, to, tz],
  );
}

export async function byStaff(from: string, to: string, tz: string, branchId: number | null) {
  const params: unknown[] = [from, to, tz];
  if (branchId != null) params.push(branchId);
  return q<{ name: string; revenue: number; n: number }>(
    `SELECT coalesce(u.name,'Former user') AS name, sum(s.total) AS revenue, count(*)::int AS n
     FROM sales s LEFT JOIN users u ON u.id = s.user_id
     WHERE s.status='completed' AND s.created_at >= ${startOf(1, 3)} AND s.created_at < ${endOf(2, 3)}${branchSql("s", 4, branchId)}
     GROUP BY 1 ORDER BY revenue DESC LIMIT 10`,
    params,
  );
}

export async function lowStock(branchId: number | null, limit = 8) {
  const params: unknown[] = [];
  let where = "p.active";
  if (branchId != null) {
    params.push(branchId);
    where += " AND b.id = $1";
  }
  return q<{ product_id: number; name: string; branch: string; qty: number; reorder_level: number }>(
    `SELECT p.id AS product_id, p.name, b.name AS branch, coalesce(st.qty,0) AS qty, p.reorder_level
     FROM products p CROSS JOIN branches b
     LEFT JOIN stock st ON st.product_id = p.id AND st.branch_id = b.id
     WHERE ${where} AND b.active AND coalesce(st.qty,0) <= p.reorder_level
     ORDER BY coalesce(st.qty,0), p.name LIMIT ${Math.trunc(limit)}`,
    params,
  );
}

export async function lowStockCount(branchId: number | null) {
  const params: unknown[] = [];
  let where = "p.active";
  if (branchId != null) {
    params.push(branchId);
    where += " AND b.id = $1";
  }
  const r = await q1<{ n: number }>(
    `SELECT count(*)::int AS n FROM products p CROSS JOIN branches b
     LEFT JOIN stock st ON st.product_id = p.id AND st.branch_id = b.id
     WHERE ${where} AND b.active AND coalesce(st.qty,0) <= p.reorder_level`,
    params,
  );
  return r?.n ?? 0;
}

export async function openRepairsCount(branchId: number | null) {
  const r = await q1<{ n: number; ready: number }>(
    `SELECT count(*) FILTER (WHERE status <> 'Collected')::int AS n,
            count(*) FILTER (WHERE status = 'Ready')::int AS ready
     FROM repairs ${branchId == null ? "" : "WHERE branch_id = $1"}`,
    branchId == null ? [] : [branchId],
  );
  return { open: r?.n ?? 0, ready: r?.ready ?? 0 };
}

export async function recentSales(branchId: number | null, limit = 8) {
  return q<{
    id: number;
    total: number;
    status: string;
    payment_method: string;
    customer_name: string;
    created_at: Date;
    branch: string;
    cashier: string | null;
  }>(
    `SELECT s.id, s.total, s.status, s.payment_method, s.customer_name, s.created_at, b.name AS branch, u.name AS cashier
     FROM sales s JOIN branches b ON b.id = s.branch_id LEFT JOIN users u ON u.id = s.user_id
     ${branchId == null ? "" : "WHERE s.branch_id = $1"}
     ORDER BY s.created_at DESC LIMIT ${Math.trunc(limit)}`,
    branchId == null ? [] : [branchId],
  );
}

export type RangeKey = "today" | "7d" | "30d" | "month" | "custom";

export function resolveRange(key: string | undefined, tz: string, customFrom?: string, customTo?: string) {
  const today = todayIn(tz);
  const k = (["today", "7d", "30d", "month", "custom"].includes(key ?? "") ? key : "7d") as RangeKey;
  if (k === "today") return { key: k, from: today, to: today };
  if (k === "30d") return { key: k, from: todayIn(tz, -29), to: today };
  if (k === "month") return { key: k, from: today.slice(0, 8) + "01", to: today };
  if (k === "custom") {
    const ok = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (ok(customFrom) && ok(customTo) && customFrom! <= customTo!) return { key: k, from: customFrom!, to: customTo! };
  }
  return { key: "7d" as RangeKey, from: todayIn(tz, -6), to: today };
}
