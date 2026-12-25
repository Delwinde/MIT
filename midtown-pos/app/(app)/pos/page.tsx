import { q } from "@/lib/db";
import { getScope, requireUser, workBranch } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PosClient, type PosProduct } from "./pos-client";

export const metadata = { title: "Sell" };
export const dynamic = "force-dynamic";

export default async function PosPage() {
  const user = await requireUser();
  const [branch, settings, scope] = await Promise.all([workBranch(), getSettings(), getScope()]);
  const products = await q<PosProduct>(
    `SELECT p.id, p.name, p.brand, p.category, p.sku, p.barcode, p.price, coalesce(st.qty, 0) AS qty
     FROM products p LEFT JOIN stock st ON st.product_id = p.id AND st.branch_id = $1
     WHERE p.active ORDER BY p.name`,
    [branch.id],
  );
  return (
    <>
      {user.role === "admin" && scope.branchId == null ? (
        <p className="mb-3 rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-muted">
          You&apos;re viewing all branches, so this sale is from <b className="text-fg">{branch.name}</b>. To sell from another branch, pick it in the branch menu first.
        </p>
      ) : null}
      <PosClient
      branch={{ id: branch.id, name: branch.name }}
      products={products}
      canOverridePrice={user.role !== "cashier"}
      maxCashierDiscount={user.role === "cashier" ? settings.maxCashierDiscount : 100}
      taxRate={settings.taxRate}
      pricesIncludeTax={settings.pricesIncludeTax}
      />
    </>
  );
}
