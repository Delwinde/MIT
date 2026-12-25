import Link from "next/link";

const CHIPS = [
  ["today", "Today"],
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["month", "This month"],
] as const;

/** Date-range chips plus a custom range. Plain links and a GET form, so it needs no JavaScript. */
export function RangeBar({
  basePath,
  current,
  from,
  to,
  extra = {},
}: {
  basePath: string;
  current: string;
  from: string;
  to: string;
  extra?: Record<string, string | undefined>;
}) {
  const href = (range: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    p.set("range", range);
    return `${basePath}?${p.toString()}`;
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {CHIPS.map(([k, label]) => (
        <Link key={k} href={href(k)} className="chip" data-active={current === k}>
          {label}
        </Link>
      ))}
      <form action={basePath} className="flex flex-wrap items-center gap-2">
        {Object.entries(extra).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <input type="hidden" name="range" value="custom" />
        <input type="date" name="from" defaultValue={from} className="input !min-h-9 !w-auto !py-1" aria-label="From date" />
        <span className="text-muted">to</span>
        <input type="date" name="to" defaultValue={to} className="input !min-h-9 !w-auto !py-1" aria-label="To date" />
        <button className="chip" data-active={current === "custom"}>
          Apply
        </button>
      </form>
    </div>
  );
}
