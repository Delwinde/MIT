import { Download } from "lucide-react";
import { getScope, requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { moneyFormatter } from "@/lib/format";
import * as Q from "@/lib/queries";
import { Bars } from "@/components/bars";
import { RangeBar } from "@/components/range-bar";
import { Empty, Figure, PageHeader } from "@/components/ui";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

function dayLabel(iso: string, long: boolean) {
  const d = new Date(iso + "T12:00:00Z");
  return new Intl.DateTimeFormat("en", { timeZone: "UTC", ...(long ? { day: "numeric", month: "short" } : { weekday: "short", day: "numeric" }) }).format(d);
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser("admin", "manager");
  const sp = await searchParams;
  const [scope, s] = await Promise.all([getScope(), getSettings()]);
  const money = moneyFormatter(s.currency);
  const tz = s.timezone;
  const range = Q.resolveRange(sp.range, tz, sp.from, sp.to);
  const b = scope.branchId;

  const [t, series, top, cats, pay, staff, branches] = await Promise.all([
    Q.totals(range.from, range.to, tz, b),
    Q.dailySeries(range.from, range.to, tz, b),
    Q.topProducts(range.from, range.to, tz, b, 8),
    Q.byCategory(range.from, range.to, tz, b),
    Q.byPayment(range.from, range.to, tz, b),
    Q.byStaff(range.from, range.to, tz, b),
    user.role === "admin" && b == null ? Q.byBranch(range.from, range.to, tz) : Promise.resolve([]),
  ]);

  const long = series.length > 10;
  const catMax = Math.max(...cats.map((c) => c.revenue), 1);
  const payTotal = pay.reduce((a, p) => a + p.revenue, 0) || 1;
  const margin = t.revenue - t.tax > 0 ? (t.profit / (t.revenue - t.tax)) * 100 : 0;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`${scope.branch ? scope.branch.name : "All branches"} · ${range.from === range.to ? range.from : `${range.from} to ${range.to}`}`}
        actions={
          <a className="btn btn-quiet" href={`/api/export/sales?from=${range.from}&to=${range.to}`}>
            <Download size={16} /> Export CSV
          </a>
        }
      />
      <RangeBar basePath="/reports" current={range.key} from={range.from} to={range.to} />

      <section className="panel p-5">
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-5">
          <Figure label="Revenue" value={money(t.revenue)} sub={`${t.count} ${t.count === 1 ? "sale" : "sales"}`} />
          <Figure label="Profit" value={money(t.profit)} sub={`${margin.toFixed(0)}% margin`} tone={t.profit >= 0 ? "mint" : "rose"} />
          <Figure label="Cost of goods" value={money(t.cost)} />
          <Figure label="Tax collected" value={money(t.tax)} />
          <Figure label="Average sale" value={money(t.avg)} />
        </div>
        <div className="mt-8">
          <p className="mb-6 text-sm font-semibold">Revenue by day</p>
          {t.count === 0 ? (
            <Empty title="No sales in this period" body="Pick a wider range to see more." />
          ) : (
            <Bars data={series.map((d) => ({ label: dayLabel(d.day, long), value: d.revenue, title: `${dayLabel(d.day, true)}: ${money(d.revenue)} · ${d.count} sales` }))} format={money} highlightLast={false} />
          )}
        </div>
      </section>

      {branches.length > 1 ? (
        <section className="panel mt-4 overflow-hidden">
          <p className="p-5 pb-2 font-display text-lg font-semibold">By branch</p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th className="num">Sales</th>
                  <th className="num">Revenue</th>
                  <th className="num">Profit</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((x) => (
                  <tr key={x.id}>
                    <td className="font-semibold">{x.name}</td>
                    <td className="num">{x.n}</td>
                    <td className="num">{money(x.revenue)}</td>
                    <td className="num font-semibold">{money(x.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <p className="font-display text-lg font-semibold">Best sellers</p>
          {top.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No sales in this period.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {top.map((x) => (
                <li key={x.name} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span>
                  <span className="tnum text-xs text-muted">{x.qty} sold</span>
                  <span className="tnum w-24 text-right font-semibold">{money(x.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <p className="font-display text-lg font-semibold">By category</p>
          {cats.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No sales in this period.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {cats.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{c.category}</span>
                    <span className="tnum">{money(c.revenue)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(c.revenue / catMax) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <p className="font-display text-lg font-semibold">How customers paid</p>
          {pay.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No sales in this period.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {pay.map((p) => (
                <li key={p.method} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex-1 font-semibold">{p.method}</span>
                  <span className="tnum text-xs text-muted">
                    {p.n} · {((p.revenue / payTotal) * 100).toFixed(0)}%
                  </span>
                  <span className="tnum w-24 text-right font-semibold">{money(p.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <p className="font-display text-lg font-semibold">By team member</p>
          {staff.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No sales in this period.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {staff.map((p) => (
                <li key={p.name} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex-1 font-semibold">{p.name}</span>
                  <span className="tnum text-xs text-muted">{p.n} {p.n === 1 ? "sale" : "sales"}</span>
                  <span className="tnum w-24 text-right font-semibold">{money(p.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
