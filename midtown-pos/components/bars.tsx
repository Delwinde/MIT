/** Responsive HTML bar chart. Server-renderable, keyboard/screen-reader friendly. */
export function Bars({
  data,
  format,
  highlightLast = true,
  height = 176,
}: {
  data: { label: string; value: number; title?: string }[];
  format: (n: number) => string;
  highlightLast?: boolean;
  height?: number;
}) {
  const max = Math.max(...data.map((d) => d.value), 0);
  const total = data.reduce((s, d) => s + d.value, 0);
  const every = data.length <= 8 ? 1 : data.length <= 16 ? 2 : Math.ceil(data.length / 8);
  return (
    <figure className="min-w-0" aria-label={`Bar chart, total ${format(total)}`}>
      <div className="relative" style={{ height }}>
        {[1, 0.5].map((f) => (
          <div key={f} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${f * 100}%` }}>
            {f === 1 ? <span className="tnum absolute -top-5 right-0 text-[0.7rem] text-muted">{format(max)}</span> : null}
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-0 border-t border-line" />
        <div className="absolute inset-0 flex items-end justify-center gap-[3px] sm:gap-1.5">
          {data.map((d, i) => {
            const pct = max > 0 ? (d.value / max) * 100 : 0;
            const last = highlightLast && i === data.length - 1;
            return (
              <div key={i} className="group relative flex h-full max-w-16 flex-1 items-end" title={d.title ?? `${d.label}: ${format(d.value)}`}>
                <div
                  className={`w-full rounded-t-md transition-colors ${last ? "bg-primary" : "bg-primary/35 group-hover:bg-primary/60"}`}
                  style={{ height: `${Math.max(pct, d.value > 0 ? 3 : 0)}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-[3px] sm:gap-1.5" aria-hidden>
        {data.map((d, i) => (
          <span key={i} className="min-w-0 max-w-16 flex-1 overflow-visible text-center text-[0.68rem] leading-none text-muted">
            {(data.length - 1 - i) % every === 0 ? <span className="inline-block whitespace-nowrap">{d.label}</span> : null}
          </span>
        ))}
      </div>
    </figure>
  );
}
