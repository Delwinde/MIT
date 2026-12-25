import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Plus } from "lucide-react";
import { q, q1 } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, moneyFormatter } from "@/lib/format";
import { receiptText } from "@/lib/receipt-text";
import { PageHeader } from "@/components/ui";
import { ReceiptActions } from "./receipt-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt" };

export default async function SalePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string; change?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const saleId = Number(id);
  if (!Number.isInteger(saleId)) notFound();

  const sale = await q1<{
    id: number;
    branch_id: number;
    branch_name: string;
    branch_address: string;
    branch_phone: string;
    cashier: string | null;
    customer_name: string;
    payment_method: string;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    tendered: number;
    note: string;
    status: string;
    created_at: Date;
  }>(
    `SELECT s.*, b.name AS branch_name, b.address AS branch_address, b.phone AS branch_phone, u.name AS cashier
     FROM sales s JOIN branches b ON b.id = s.branch_id LEFT JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [saleId],
  );
  if (!sale || (user.role !== "admin" && sale.branch_id !== user.branch_id)) notFound();

  const [items, settings] = await Promise.all([
    q<{ name: string; qty: number; unit_price: number }>("SELECT name, qty, unit_price FROM sale_items WHERE sale_id=$1 ORDER BY id", [saleId]),
    getSettings(),
  ]);
  const money = moneyFormatter(settings.currency);
  const when = fmtDateTime(sale.created_at, settings.timezone);
  const voided = sale.status === "voided";
  const change = sale.payment_method === "Cash" ? Math.max(0, sale.tendered - sale.total) : 0;

  const text = receiptText(
    {
      shopName: settings.shopName,
      branchName: sale.branch_name,
      branchAddress: sale.branch_address,
      branchPhone: sale.branch_phone,
      id: sale.id,
      when,
      customer: sale.customer_name,
      cashier: sale.cashier ?? "",
      payment: sale.payment_method,
      items,
      subtotal: sale.subtotal,
      discount: sale.discount,
      tax: sale.tax,
      total: sale.total,
      tendered: sale.tendered,
      note: sale.note,
      footer: [settings.receiptFooter, settings.warrantyNote].filter(Boolean).join("\n"),
      voided,
    },
    money,
  );

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={`Receipt #${sale.id}`}
          subtitle={`${sale.branch_name} · ${when}`}
          actions={
            sp.new ? (
              <Link href="/pos" className="btn btn-primary">
                <Plus size={16} /> New sale
              </Link>
            ) : (
              <Link href="/sales" className="btn btn-quiet">
                All sales
              </Link>
            )
          }
        />
        {sp.new && !voided ? (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-mint/30 bg-mint-soft px-4 py-3 text-mint">
            <CheckCircle2 size={22} />
            <div>
              <p className="font-display text-lg font-semibold leading-tight">Sale complete</p>
              {change > 0 || Number(sp.change) > 0 ? (
                <p className="tnum text-sm">Give {money(change || Number(sp.change))} change.</p>
              ) : (
                <p className="text-sm">{money(sale.total)} received.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[22rem_1fr]">
        <article className="tape print-area px-6 pb-12 pt-10 text-[0.9rem] drop-shadow-[0_10px_24px_rgba(13,23,48,0.18)]">
          <div className="text-center">
            <p className="font-display text-xl font-semibold uppercase tracking-wide">{settings.shopName}</p>
            <p className="text-sm">{sale.branch_name}</p>
            {sale.branch_address ? <p className="tape-muted text-xs">{sale.branch_address}</p> : null}
            {sale.branch_phone ? <p className="tape-muted text-xs">Tel {sale.branch_phone}</p> : null}
          </div>
          <div className="tape-rule my-3" />
          <div className="tnum tape-muted space-y-0.5 text-xs">
            <p>
              Receipt #{sale.id}
              {voided ? <b className="ml-2 text-rose">VOIDED</b> : null}
            </p>
            <p>{when}</p>
            {sale.customer_name ? <p>Customer: {sale.customer_name}</p> : null}
            {sale.cashier ? <p>Served by {sale.cashier}</p> : null}
          </div>
          <div className="tape-rule my-3" />
          <ul className="space-y-2">
            {items.map((i, k) => (
              <li key={k}>
                <p className="font-semibold leading-snug">{i.name}</p>
                <p className="tnum tape-muted flex justify-between text-xs">
                  <span>
                    {i.qty} × {money(i.unit_price)}
                  </span>
                  <span className="text-[0.9rem] text-[inherit]">{money(i.qty * i.unit_price)}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="tape-rule my-3" />
          <div className="tnum space-y-1">
            {sale.discount > 0 ? (
              <>
                <Line label="Subtotal" value={money(sale.subtotal)} />
                <Line label="Discount" value={`− ${money(sale.discount)}`} />
              </>
            ) : null}
            {sale.tax > 0 ? <Line label="Tax" value={money(sale.tax)} /> : null}
            <div className={`flex items-baseline justify-between font-display text-2xl font-semibold ${voided ? "line-through opacity-60" : ""}`}>
              <span>Total</span>
              <span>{money(sale.total)}</span>
            </div>
            <Line label={`Paid by ${sale.payment_method}`} value={sale.payment_method === "Cash" ? money(sale.tendered) : money(sale.total)} />
            {change > 0 ? <Line label="Change" value={money(change)} /> : null}
          </div>
          {sale.note ? <p className="tape-muted mt-3 text-xs">{sale.note}</p> : null}
          {settings.receiptFooter || settings.warrantyNote ? (
            <>
              <div className="tape-rule my-3" />
              <p className="text-center text-xs">{settings.receiptFooter}</p>
              {settings.warrantyNote ? <p className="tape-muted mt-1 text-center text-xs">{settings.warrantyNote}</p> : null}
            </>
          ) : null}
        </article>

        <div className="no-print">
          <ReceiptActions saleId={sale.id} text={text} canVoid={user.role !== "cashier" && !voided} />
          {voided ? <p className="mt-4 text-sm text-muted">This sale was voided. Its items are back in stock and it no longer counts in reports.</p> : null}
        </div>
      </div>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="tape-muted flex justify-between text-sm">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
