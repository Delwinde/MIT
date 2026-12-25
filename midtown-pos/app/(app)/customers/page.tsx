import Link from "next/link";
import { UserPlus } from "lucide-react";
import { q } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDate, moneyFormatter } from "@/lib/format";
import { saveCustomer } from "@/lib/actions/catalog";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const s = await getSettings();
  const money = moneyFormatter(s.currency);
  const term = (sp.q ?? "").trim().slice(0, 60);
  const like = `%${term.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  const rows = await q<{ id: number; name: string; phone: string; email: string; visits: number; spent: number; last: Date | null }>(
    `SELECT c.id, c.name, c.phone, c.email,
            count(s.id) FILTER (WHERE s.status='completed')::int AS visits,
            coalesce(sum(s.total) FILTER (WHERE s.status='completed'),0) AS spent,
            max(s.created_at) FILTER (WHERE s.status='completed') AS last
     FROM customers c LEFT JOIN sales s ON s.customer_id = c.id
     WHERE $1 = '' OR c.name ILIKE $2 OR c.phone ILIKE $2 OR c.email ILIKE $2
     GROUP BY c.id ORDER BY max(s.created_at) DESC NULLS LAST, c.created_at DESC LIMIT 200`,
    [term, like],
  );
  return (
    <>
      <PageHeader title="Customers" subtitle={`${rows.length} ${rows.length === 1 ? "customer" : "customers"}`} />
      <details className="panel mb-4 max-w-3xl">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold">
          <UserPlus size={17} /> Add a customer
        </summary>
        <div className="border-t border-line p-4">
          <ActionForm action={saveCustomer} resetOnSuccess className="grid gap-3 sm:grid-cols-3">
            <Field label="Name">
              <input className="input" name="name" required />
            </Field>
            <Field label="Phone">
              <input className="input" name="phone" inputMode="tel" />
            </Field>
            <Field label="Email">
              <input className="input" name="email" type="email" />
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton pendingText="Saving…">Add customer</SubmitButton>
            </div>
          </ActionForm>
        </div>
      </details>
      <form action="/customers" className="mb-4 flex gap-2">
        <input className="input max-w-sm" name="q" defaultValue={term} placeholder="Search name, phone or email" aria-label="Search customers" />
        <button className="btn btn-quiet">Search</button>
      </form>
      <div className="panel overflow-hidden">
        {rows.length === 0 ? (
          <Empty title="No customers yet" body="Add customers here, at the till, or when you log a repair." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th className="num">Purchases</th>
                  <th className="num">Spent</th>
                  <th>Last visit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/customers/${c.id}`} className="font-semibold hover:text-primary">
                        {c.name}
                      </Link>
                      {c.email ? <p className="text-xs text-muted">{c.email}</p> : null}
                    </td>
                    <td>{c.phone || "—"}</td>
                    <td className="num">{c.visits}</td>
                    <td className="num font-semibold">{money(c.spent)}</td>
                    <td className="text-muted">{c.last ? fmtDate(c.last, s.timezone) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
