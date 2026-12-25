import Link from "next/link";
import { AlertTriangle, ArrowRight, PackagePlus, Plus, Wrench } from "lucide-react";
import { getScope, requireUser } from "@/lib/auth";
import { q1 } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { fmtTime, moneyFormatter, todayIn } from "@/lib/format";
import * as Q from "@/lib/queries";
import { Bars } from "@/components/bars";
import { Empty, Figure, Led, PageHeader } from "@/components/ui";

export const metadata = { title: "Home" };

function hourIn(tz: string) {
  return Number(new Intl.DateTimeFormat("en", { timeZone: tz, hour: "numeric", hour12: false }).format(new Date())) % 24;
}

function dayLabel(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  return new Intl.DateTimeFormat("en", { timeZone: "UTC", weekday: "short", day: "numeric" }).format(d);
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const [scope, s, sp] = await Promise.all([getScope(), getSettings(), searchParams]);
  const money = moneyFormatter(s.currency);
  const tz = s.timezone;
  const b = scope.branchId;
  const today = todayIn(tz);
  const yesterday = todayIn(tz, -1);
  const canSeeProfit = user.role !== "cashier";

  const productCount = user.role === "cashier" ? 1 : ((await q1<{ n: number }>("SELECT count(*)::int AS n FROM products"))?.n ?? 0);

  const [tToday, tYest, series, top, lowN, low, repairs, recent, branches] = await Promise.all([
    Q.totals(today, today, tz, b),
    Q.totals(yesterday, yesterday, tz, b),
    Q.dailySeries(todayIn(tz, -13), today, tz, b),
    Q.topProducts(todayIn(tz, -6), today, tz, b, 5),
    Q.lowStockCount(b),
    Q.lowStock(b, 5),
    Q.openRepairsCount(b),
    Q.recentSales(b, 6),
    user.role === "admin" && b == null ? Q.byBranch(todayIn(tz, -6), today, tz) : Promise.resolve([]),
  ]);

  const h = hourIn(tz);
  const greeting = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const delta = tYest.revenue > 0 ? ((tToday.revenue - tYest.revenue) / tYest.revenue) * 100 : null;
  const week = series.slice(-7).reduce((a, d) => a + d.revenue, 0);
  const maxBranch = Math.max(...branches.map((x) => x.revenue), 1);

  return (
    <>
      {sp.denied ? (
        <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-amber/30 bg-amber-soft px-3 py-2.5 text-sm text-amber">
          <AlertTriangle size={16} /> Your role doesn&apos;t have access to that page.
        </div>
      ) : null}

      <PageHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        subtitle={scope.branch ? `Showing ${scope.branch.name}` : "Showing all branches"}
        actions={
          <>
            <Link href="/repairs/new" className="btn btn-quiet">
              <Wrench size={16} /> New repair
            </Link>
            <Link href="/pos" className="btn btn-primary">
              <Plus size={16} /> New sale
            </Link>
          </>
        }
      />

      {productCount === 0 ? (
        <section className="panel mb-4 p-5">
          <p className="font-display text-lg font-semibold">Set up your shop</p>
          <ol className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            {[
              user.role === "admin" ? { href: "/settings", t: "Check your settings", d: "Currency, timezone and tax." } : null,
              user.role === "admin" ? { href: "/branches", t: "Name your branches", d: "Then add your team under Team." } : null,
              { href: "/products/new", t: "Add your first product", d: "Laptops, accessories, parts, with opening stock." },
            ]
              .filter(Boolean)
              .map((s, i) => (
                <li key={i}>
                  <Link href={s!.href} className="flex h-full gap-3 rounded-xl border border-line p-3.5 hover:border-primary">
                    <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft font-display font-semibold text-primary">{i + 1}</span>
                    <span>
                      <b className="block">{s!.t}</b>
                      <span className="text-muted">{s!.d}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ol>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <section className="panel min-w-0 p-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            <Figure
              label="Sold today"
              value={money(tToday.revenue)}
              sub={
                delta == null ? "No sales yesterday" : `${delta >= 0 ? "Up" : "Down"} ${Math.abs(delta).toFixed(0)}% on yesterday`
              }
            />
            <Figure label="Sales today" value={tToday.count} sub={tToday.count ? `${money(tToday.avg)} average` : "None yet"} />
            {canSeeProfit ? <Figure label="Profit today" value={money(tToday.profit)} sub="After cost and tax" /> : null}
            <Figure label="Last 7 days" value={money(week)} />
          </div>
          <div className="mt-8">
            <p className="mb-6 text-sm font-semibold">Sales, last 14 days</p>
            <Bars data={series.map((d) => ({ label: dayLabel(d.day), value: d.revenue, title: `${dayLabel(d.day)}: ${money(d.revenue)} · ${d.count} sales` }))} format={money} />
          </div>
        </section>

        <aside className="panel min-w-0 divide-y divide-line">
          <div className="p-5">
            <p className="font-display text-lg font-semibold">Needs attention</p>
          </div>
          <Link href="/inventory?low=1" className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface2">
            <span className={`led ${lowN ? "led-amber" : "led-mint"}`} />
            <span className="flex-1 text-sm">
              <b className="tnum">{lowN}</b> {lowN === 1 ? "item is" : "items are"} low on stock
            </span>
            <ArrowRight size={16} className="text-muted" />
          </Link>
          <Link href="/repairs" className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface2">
            <span className={`led ${repairs.ready ? "led-mint" : "led-grey"}`} />
            <span className="flex-1 text-sm">
              <b className="tnum">{repairs.ready}</b> {repairs.ready === 1 ? "repair is" : "repairs are"} ready to collect
            </span>
            <ArrowRight size={16} className="text-muted" />
          </Link>
          <Link href="/repairs" className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface2">
            <span className="led led-blue" />
            <span className="flex-1 text-sm">
              <b className="tnum">{repairs.open}</b> open repair {repairs.open === 1 ? "job" : "jobs"}
            </span>
            <ArrowRight size={16} className="text-muted" />
          </Link>
          {low.length ? (
            <ul className="space-y-2 p-5 text-sm">
              {low.map((l, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {l.name}
                    {b == null ? <span className="text-muted"> · {l.branch}</span> : null}
                  </span>
                  <span className={`tnum shrink-0 whitespace-nowrap font-semibold ${l.qty === 0 ? "text-rose" : "text-amber"}`}>{l.qty} left</span>
                </li>
              ))}
            </ul>
          ) : null}
          {user.role !== "cashier" ? (
            <div className="p-4">
              <Link href="/inventory" className="btn btn-quiet w-full">
                <PackagePlus size={16} /> Receive stock
              </Link>
            </div>
          ) : null}
        </aside>
      </div>

      {branches.length > 1 ? (
        <section className="panel mt-4 p-5">
          <p className="font-display text-lg font-semibold">Branches, last 7 days</p>
          <ul className="mt-4 space-y-3.5">
            {branches.map((x) => (
              <li key={x.id} className="grid grid-cols-[minmax(6rem,11rem)_1fr_auto] items-center gap-4">
                <span className="truncate text-sm font-semibold">{x.name}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-surface2">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(x.revenue / maxBranch) * 100}%` }} />
                </span>
                <span className="tnum text-right text-sm">
                  <b>{money(x.revenue)}</b> <span className="text-muted">· {x.n} {x.n === 1 ? "sale" : "sales"}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="panel">
          <div className="flex items-center justify-between p-5 pb-2">
            <p className="font-display text-lg font-semibold">Recent sales</p>
            <Link href="/sales" className="text-sm font-semibold text-primary">
              See all
            </Link>
          </div>
          {recent.length === 0 ? (
            <Empty title="No sales yet" body="Your first sale will show up here." action={{ href: "/pos", label: "Start selling" }} />
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/sales/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        #{r.id} · {r.customer_name || "Walk-in"}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {fmtTime(r.created_at, tz)} · {r.payment_method}
                        {b == null ? ` · ${r.branch}` : ""}
                      </p>
                    </div>
                    {r.status === "voided" ? <Led tone="rose">Voided</Led> : null}
                    <span className={`tnum text-sm font-semibold ${r.status === "voided" ? "text-muted line-through" : ""}`}>{money(r.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <p className="p-5 pb-2 font-display text-lg font-semibold">Best sellers, last 7 days</p>
          {top.length === 0 ? (
            <Empty title="Nothing sold this week" body="Best sellers appear after your first sales." />
          ) : (
            <ul className="divide-y divide-line">
              {top.map((t) => (
                <li key={t.name} className="flex items-center gap-3 px-5 py-3">
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.name}</span>
                  <span className="tnum text-xs text-muted">{t.qty} sold</span>
                  <span className="tnum w-24 text-right text-sm font-semibold">{money(t.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
