import Link from "next/link";
import { Plus } from "lucide-react";
import { q } from "@/lib/db";
import { getScope, requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDate, moneyFormatter } from "@/lib/format";
import { REPAIR_STATUSES } from "@/lib/constants";
import { Empty, Led, PageHeader, repairTone } from "@/components/ui";

export const metadata = { title: "Repairs" };
export const dynamic = "force-dynamic";

export default async function RepairsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [scope, s] = await Promise.all([getScope(), getSettings()]);
  const money = moneyFormatter(s.currency);
  const term = (sp.q ?? "").trim().slice(0, 60);
  const status = sp.status && REPAIR_STATUSES.includes(sp.status as never) ? sp.status : "open";

  const params: unknown[] = [];
  let where = "true";
  if (scope.branchId != null) {
    params.push(scope.branchId);
    where += ` AND r.branch_id = $${params.length}`;
  }
  const counts = await q<{ status: string; n: number }>(`SELECT r.status, count(*)::int AS n FROM repairs r WHERE ${where} GROUP BY 1`, params);
  const countOf = (st: string) => counts.find((c) => c.status === st)?.n ?? 0;
  const openN = counts.filter((c) => c.status !== "Collected").reduce((a, c) => a + c.n, 0);

  if (status === "open") where += " AND r.status <> 'Collected'";
  else {
    params.push(status);
    where += ` AND r.status = $${params.length}`;
  }
  if (term) {
    params.push(`%${term.replace(/[%_\\]/g, (m) => "\\" + m)}%`);
    where += ` AND (r.customer_name ILIKE $${params.length} OR r.device ILIKE $${params.length} OR r.phone ILIKE $${params.length} OR r.serial ILIKE $${params.length})`;
  }
  const rows = await q<any>(
    `SELECT r.*, b.name AS branch_name FROM repairs r JOIN branches b ON b.id = r.branch_id
     WHERE ${where} ORDER BY (r.status = 'Ready') DESC, r.created_at DESC LIMIT 200`,
    params,
  );

  const tab = (key: string, label: string, n: number) => (
    <Link key={key} href={`/repairs?status=${encodeURIComponent(key)}${term ? `&q=${encodeURIComponent(term)}` : ""}`} className="chip" data-active={status === key}>
      {label} <span className="tnum opacity-60">{n}</span>
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Repairs"
        subtitle={scope.branch ? scope.branch.name : "All branches"}
        actions={
          <Link href="/repairs/new" className="btn btn-primary">
            <Plus size={16} /> New job
          </Link>
        }
      />
      <div className="scroll-hide -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {tab("open", "Open", openN)}
        {REPAIR_STATUSES.map((st) => tab(st, st, countOf(st)))}
      </div>
      <form action="/repairs" className="mb-4 flex gap-2">
        <input type="hidden" name="status" value={status} />
        <input className="input max-w-sm" name="q" defaultValue={term} placeholder="Customer, phone, device or serial" aria-label="Search repairs" />
        <button className="btn btn-quiet">Search</button>
      </form>

      {rows.length === 0 ? (
        <div className="panel">
          <Empty title="No repair jobs here" body="Log a device when it comes in and track it through to pickup." action={{ href: "/repairs/new", label: "New job" }} />
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r: any) => {
            const charge = r.final_cost > 0 ? r.final_cost : r.estimate;
            return (
              <li key={r.id}>
                <Link href={`/repairs/${r.id}`} className="panel block h-full p-4 transition-colors hover:border-primary">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-lg font-semibold leading-snug">{r.device}</p>
                    <Led tone={repairTone(r.status)}>{r.status}</Led>
                  </div>
                  <p className="mt-0.5 text-sm">
                    {r.customer_name}
                    {r.phone ? <span className="text-muted"> · {r.phone}</span> : null}
                  </p>
                  {r.issue ? <p className="mt-2 line-clamp-2 text-sm text-muted">{r.issue}</p> : null}
                  <div className="tnum mt-3 flex items-center justify-between text-xs text-muted">
                    <span>
                      #{r.id} · {fmtDate(r.created_at, s.timezone)}
                      {scope.branchId == null ? ` · ${r.branch_name}` : ""}
                    </span>
                    {charge > 0 ? (
                      <span className="text-sm font-semibold text-fg">
                        {r.status === "Collected" ? money(charge) : `Due ${money(Math.max(0, charge - r.deposit))}`}
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
