"use client";

import { useRef } from "react";
import { Store } from "lucide-react";
import { switchBranchAction } from "@/lib/actions/auth";

export function BranchSwitcher({
  branches,
  current,
  dark = false,
}: {
  branches: { id: number; name: string }[];
  current: number | null;
  dark?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={switchBranchAction} className="relative">
      <Store size={16} className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${dark ? "text-white/60" : "text-muted"}`} />
      <select
        name="branch"
        aria-label="Branch"
        defaultValue={current ?? "all"}
        onChange={() => ref.current?.requestSubmit()}
        className={`h-10 w-full cursor-pointer appearance-none rounded-xl border pl-9 pr-8 text-sm font-semibold ${
          dark
            ? "border-white/15 bg-white/8 text-white [&>option]:text-black"
            : "border-line bg-surface text-fg"
        }`}
      >
        <option value="all">All branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </form>
  );
}
