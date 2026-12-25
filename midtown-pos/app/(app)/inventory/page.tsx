import { q } from "@/lib/db";
import { requireUser, workBranch, getScope } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { InventoryTable, type StockRow } from "./inventory-table";

export const metadata = { title: "Stock" };
export const dynamic = "force-dynamic";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; low?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [branch, scope] = await Promise.all([workBranch(), getScope()]);
  const rows = await q<StockRow>(
    `SELECT p.id, p.name, p.brand, p.category, p.sku, p.reorder_level,
            coalesce(st.qty,0) AS qty,
            coalesce((SELECT sum(qty) FROM stock WHERE product_id = p.id AND branch_id <> $1),0)::int AS elsewhere
     FROM products p LEFT JOIN stock st ON st.product_id = p.id AND st.branch_id = $1
     WHERE p.active ORDER BY p.name`,
    [branch.id],
  );
  const others = scope.branches.length ? scope.branches : [];
  const allBranches = user.role === "admin" ? others : await q<{ id: number; name: string }>("SELECT id, name FROM branches WHERE active ORDER BY name");
  return (
    <>
      <PageHeader title="Stock" subtitle={`${branch.name} · ${rows.length} products`} />
      <InventoryTable
        rows={rows}
        branch={{ id: branch.id, name: branch.name }}
        otherBranches={allBranches.filter((b) => b.id !== branch.id).map((b) => ({ id: b.id, name: b.name }))}
        canEdit={user.role !== "cashier"}
        initialLow={!!sp.low}
        initialQuery={sp.q ?? ""}
        adminAll={user.role === "admin" && scope.branchId == null}
      />
    </>
  );
}
