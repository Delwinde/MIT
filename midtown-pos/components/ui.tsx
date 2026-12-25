import type { ReactNode } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[1.65rem] font-semibold leading-tight md:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-surface2 text-muted">
        <Inbox size={22} />
      </span>
      <p className="font-display text-lg font-semibold">{title}</p>
      {body ? <p className="max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? (
        <Link href={action.href} className="btn btn-primary mt-2">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function Led({ tone, children }: { tone: "mint" | "amber" | "rose" | "blue" | "grey"; children?: ReactNode }) {
  return (
    <span className="badge">
      <span className={`led led-${tone}`} aria-hidden />
      {children}
    </span>
  );
}

export function repairTone(status: string): "mint" | "amber" | "rose" | "blue" | "grey" {
  switch (status) {
    case "Ready":
      return "mint";
    case "Awaiting parts":
      return "amber";
    case "Collected":
      return "grey";
    case "Received":
      return "rose";
    default:
      return "blue";
  }
}

/** Large figure with a small caption; the dashboard's quick read. */
export function Figure({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "mint" | "amber" | "rose";
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-[0.8rem] font-semibold text-muted">
        {tone ? <span className={`led led-${tone}`} aria-hidden /> : null}
        {label}
      </p>
      <p className="tnum font-display mt-0.5 truncate text-[1.7rem] font-semibold leading-tight md:text-[1.9rem]">{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted">{sub}</p> : null}
    </div>
  );
}

export function Pager({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
      <span className="text-muted">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link className="btn btn-quiet btn-sm" href={hrefFor(page - 1)}>
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link className="btn btn-quiet btn-sm" href={hrefFor(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </div>
  );
}
