import { NextRequest } from "next/server";
import { q } from "@/lib/db";
import { getScope, getUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { resolveRange } from "@/lib/queries";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = v instanceof Date ? v.toISOString() : String(v ?? "");
  // stop spreadsheet formula injection from customer / product names
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

/** Sales export for the selected range and branch. Managers and administrators only. */
export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  if (user.role === "cashier") return new Response("Not allowed", { status: 403 });
  const [scope, s] = await Promise.all([getScope(), getSettings()]);
  const sp = req.nextUrl.searchParams;
  const range = resolveRange("custom", s.timezone, sp.get("from") ?? undefined, sp.get("to") ?? undefined);

  const params: unknown[] = [range.from, range.to, s.timezone];
  let where = `s.created_at >= (($1::date)::timestamp AT TIME ZONE $3) AND s.created_at < ((($2::date + 1))::timestamp AT TIME ZONE $3)`;
  if (scope.branchId != null) {
    params.push(scope.branchId);
    where += ` AND s.branch_id = $4`;
  }
  const rows = await q(
    `SELECT s.id, s.created_at, b.name AS branch, u.name AS cashier, s.customer_name, s.payment_method, s.status,
            i.name AS item, i.qty, i.unit_price, i.unit_cost, s.discount, s.tax, s.total
     FROM sales s JOIN branches b ON b.id = s.branch_id LEFT JOIN users u ON u.id = s.user_id
     JOIN sale_items i ON i.sale_id = s.id
     WHERE ${where} ORDER BY s.created_at, s.id, i.id`,
    params,
  );
  const head = ["Receipt", "Date (UTC)", "Branch", "Cashier", "Customer", "Payment", "Status", "Item", "Qty", "Unit price", "Unit cost", "Sale discount", "Sale tax", "Sale total"];
  const body = rows.map((r) =>
    [r.id, r.created_at, r.branch, r.cashier, r.customer_name, r.payment_method, r.status, r.item, r.qty, r.unit_price, r.unit_cost, r.discount, r.tax, r.total].map(cell).join(","),
  );
  return new Response("\ufeff" + [head.map(cell).join(","), ...body].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sales_${range.from}_to_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
