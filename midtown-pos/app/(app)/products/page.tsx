import Link from "next/link";
import { Plus } from "lucide-react";
import { q } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { moneyFormatter } from "@/lib/format";
import { Empty, Led, PageHeader } from "@/components/ui";

export const metadata = { title: "Products" };
export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; archived?: string }> }) {
  await requireUser("admin", "manager");
  const sp = await searchParams;
  const s = await getSettings();
  const money = moneyFormatter(s.currency);
  const term = (sp.q ?? "").trim().slice(0, 60);
  const params: unknown[] = [!!sp.archived];
  let where = "p.active = NOT $1::boolean";
  if (term) {
    params.push(`%${term.replace(/[%_\\]/g, (m) => "\\" + m)}%`);
    where += ` AND (p.name ILIKE $${params.length} OR p.brand ILIKE $${params.length} OR p.sku ILIKE $${params.length} OR p.barcode = $${params.length + 1})`;
    params.push(term);
  }
  if (sp.cat) {
    params.push(sp.cat);
    where += ` AND p.category = $${params.length}`;
  }
  const rows = await q<{ id: number; name: string; brand: string; category: string; sku: string; cost: number; price: number; total: number; reorder_level: number }>(
    `SELECT p.id, p.name, p.brand, p.category, p.sku, p.cost, p.price, p.reorder_level,
            coalesce((SELECT sum(qty) FROM stock WHERE product_id = p.id),0)::int AS total
     FROM products p WHERE ${where} ORDER BY p.name LIMIT 300`,
    params,
  );
  const cats = await q<{ category: string }>("SELECT DISTINCT category FROM products ORDER BY 1");

  return (
    <>
      <PageHeader
        title="Products"
        subtitle={sp.archived ? "Archived products" : `${rows.length} ${rows.length === 1 ? "product" : "products"}`}
        actions={
          <Link href="/products/new" className="btn btn-primary">
            <Plus size={16} /> Add product
          </Link>
        }
      />
      <form className="mb-4 flex flex-wrap gap-2" action="/products">
        <input className="input max-w-xs" name="q" defaultValue={term} placeholder="Search name, brand, SKU or barcode" aria-label="Search products" />
        <select className="select !w-auto" name="cat" defaultValue={sp.cat ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c.category}>{c.category}</option>
          ))}
        </select>
        <button className="btn btn-quiet">Filter</button>
        <Link href={sp.archived ? "/products" : "/products?archived=1"} className="btn btn-quiet">
          {sp.archived ? "Show active" : "Show archived"}
        </Link>
      </form>
      <div className="panel overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No products found" body="Add your laptops, accessories and parts to start selling." action={{ href: "/products/new", label: "Add product" }} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="num">Cost</th>
                  <th className="num">Price</th>
                  <th className="num">Margin</th>
                  <th className="num">In stock (all branches)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const margin = p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/products/${p.id}`} className="font-semibold hover:text-primary">
                          {p.name}
                        </Link>
                        <p className="text-xs text-muted">{[p.brand, p.sku].filter(Boolean).join(" · ")}</p>
                      </td>
                      <td>{p.category}</td>
                      <td className="num text-muted">{money(p.cost)}</td>
                      <td className="num font-semibold">{money(p.price)}</td>
                      <td className="num">{margin.toFixed(0)}%</td>
                      <td className="num">
                        <Led tone={p.total === 0 ? "rose" : p.total <= p.reorder_level ? "amber" : "mint"}>{p.total}</Led>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
