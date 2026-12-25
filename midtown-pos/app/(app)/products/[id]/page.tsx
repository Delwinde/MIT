import { notFound } from "next/navigation";
import { q, q1 } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { archiveProduct } from "@/lib/actions/catalog";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "@/components/product-form";

export const metadata = { title: "Edit product" };
export const dynamic = "force-dynamic";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("admin", "manager");
  const { id } = await params;
  if (!Number.isInteger(Number(id))) notFound();
  const p = await q1<{ id: number; name: string; brand: string; category: string; sku: string; barcode: string; cost: number; price: number; reorder_level: number; active: boolean }>(
    "SELECT * FROM products WHERE id = $1",
    [Number(id)],
  );
  if (!p) notFound();
  const [s, stock] = await Promise.all([
    getSettings(),
    q<{ name: string; qty: number }>(
      "SELECT b.name, coalesce(st.qty,0) AS qty FROM branches b LEFT JOIN stock st ON st.branch_id=b.id AND st.product_id=$1 WHERE b.active ORDER BY b.name",
      [p.id],
    ),
  ]);
  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={p.active ? "Active" : "Archived: hidden from the till"}
        actions={
          <form action={archiveProduct}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="active" value={String(!p.active)} />
            <button className={`btn ${p.active ? "btn-danger" : "btn-quiet"}`}>{p.active ? "Archive product" : "Restore product"}</button>
          </form>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {stock.map((x) => (
          <span key={x.name} className="badge">
            <span className={`led ${x.qty === 0 ? "led-rose" : x.qty <= p.reorder_level ? "led-amber" : "led-mint"}`} />
            {x.name}: <b className="tnum">{x.qty}</b>
          </span>
        ))}
      </div>
      <ProductForm v={p} currency={s.currency} />
    </>
  );
}
