import Link from "next/link";
import { notFound } from "next/navigation";
import { q, q1 } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, moneyFormatter } from "@/lib/format";
import { saveCustomer } from "@/lib/actions/catalog";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { Empty, Led, PageHeader } from "@/components/ui";

export const metadata = { title: "Customer" };
export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!Number.isInteger(Number(id))) notFound();
  const c = await q1<{ id: number; name: string; phone: string; email: string }>("SELECT id, name, phone, email FROM customers WHERE id=$1", [Number(id)]);
  if (!c) notFound();
  const s = await getSettings();
  const money = moneyFormatter(s.currency);
  const own = user.role === "admin" ? "" : " AND s.branch_id = " + Number(user.branch_id ?? 0);
  const sales = await q<{ id: number; total: number; status: string; created_at: Date; branch: string }>(
    `SELECT s.id, s.total, s.status, s.created_at, b.name AS branch FROM sales s JOIN branches b ON b.id = s.branch_id
     WHERE s.customer_id = $1${own} ORDER BY s.created_at DESC LIMIT 50`,
    [c.id],
  );
  return (
    <>
      <PageHeader title={c.name} subtitle="Customer" />
      <div className="grid items-start gap-5 lg:grid-cols-[24rem_1fr]">
        <section className="panel p-5">
          <ActionForm action={saveCustomer}>
            <input type="hidden" name="id" value={c.id} />
            <Field label="Name">
              <input className="input" name="name" defaultValue={c.name} required />
            </Field>
            <Field label="Phone">
              <input className="input" name="phone" inputMode="tel" defaultValue={c.phone} />
            </Field>
            <Field label="Email">
              <input className="input" name="email" type="email" defaultValue={c.email} />
            </Field>
            <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
          </ActionForm>
        </section>
        <section className="panel overflow-hidden">
          <p className="p-5 pb-2 font-display text-lg font-semibold">Purchases</p>
          {sales.length === 0 ? (
            <Empty title="No purchases yet" body="Sales linked to this customer will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {sales.map((r) => (
                <li key={r.id}>
                  <Link href={`/sales/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">Receipt #{r.id}</p>
                      <p className="text-xs text-muted">
                        {fmtDateTime(r.created_at, s.timezone)} · {r.branch}
                      </p>
                    </div>
                    {r.status === "voided" ? <Led tone="rose">Voided</Led> : null}
                    <span className="tnum text-sm font-semibold">{money(r.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
