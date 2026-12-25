"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, PackagePlus, Search, X } from "lucide-react";
import { adjustStock, transferStock } from "@/lib/actions/inventory";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { Empty } from "@/components/ui";

export type StockRow = {
  id: number;
  name: string;
  brand: string;
  category: string;
  sku: string;
  reorder_level: number;
  qty: number;
  elsewhere: number;
};

type Mode = { kind: "adjust" | "transfer"; row: StockRow } | null;

export function InventoryTable({
  rows,
  branch,
  otherBranches,
  canEdit,
  initialLow,
  initialQuery,
  adminAll,
}: {
  rows: StockRow[];
  branch: { id: number; name: string };
  otherBranches: { id: number; name: string }[];
  canEdit: boolean;
  initialLow: boolean;
  initialQuery: string;
  adminAll: boolean;
}) {
  const [term, setTerm] = useState(initialQuery);
  const [low, setLow] = useState(initialLow);
  const [mode, setMode] = useState<Mode>(null);

  const shown = useMemo(() => {
    const t = term.trim().toLowerCase();
    return rows.filter(
      (r) => (!low || r.qty <= r.reorder_level) && (!t || r.name.toLowerCase().includes(t) || r.brand.toLowerCase().includes(t) || r.sku.toLowerCase().includes(t) || r.category.toLowerCase().includes(t)),
    );
  }, [rows, term, low]);
  const lowCount = rows.filter((r) => r.qty <= r.reorder_level).length;
  const tone = (r: StockRow) => (r.qty === 0 ? "rose" : r.qty <= r.reorder_level ? "amber" : "mint");

  return (
    <>
      {adminAll ? (
        <p className="mb-3 rounded-xl border border-line bg-surface2 px-3 py-2 text-sm text-muted">
          You&apos;re viewing all branches, so stock is shown for <b className="text-fg">{branch.name}</b>. Pick another branch at the top to manage it.
        </p>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input !pl-9" placeholder="Search stock" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search stock" />
        </div>
        <button className="chip" aria-pressed={low} onClick={() => setLow((v) => !v)}>
          <span className="led led-amber" /> Low stock ({lowCount})
        </button>
      </div>

      <div className="panel overflow-hidden">
        {shown.length === 0 ? (
          <Empty title={low ? "Nothing is running low" : "No products found"} body={low ? "Every product is above its alert level here." : "Try a different search."} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Here</th>
                  <th className="num">Other branches</th>
                  <th className="num">Alert at</th>
                  {canEdit ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs text-muted">{[r.brand, r.category].filter(Boolean).join(" · ")}</p>
                    </td>
                    <td className="num">
                      <span className="inline-flex items-center gap-2 font-display text-lg font-semibold">
                        <span className={`led led-${tone(r)}`} />
                        {r.qty}
                      </span>
                    </td>
                    <td className="num text-muted">{r.elsewhere}</td>
                    <td className="num text-muted">{r.reorder_level}</td>
                    {canEdit ? (
                      <td className="whitespace-nowrap text-right">
                        <button className="btn btn-quiet btn-sm" onClick={() => setMode({ kind: "adjust", row: r })}>
                          <PackagePlus size={14} /> Update
                        </button>{" "}
                        {otherBranches.length ? (
                          <button className="btn btn-quiet btn-sm" onClick={() => setMode({ kind: "transfer", row: r })} disabled={r.qty === 0}>
                            <ArrowLeftRight size={14} /> Transfer
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {mode ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgb(7_13_29/0.55)] sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <button className="absolute inset-0" aria-label="Close" onClick={() => setMode(null)} tabIndex={-1} />
          <div className="pop-in panel floating safe-bottom relative w-full max-w-md rounded-b-none p-5 sm:rounded-b-[0.9rem]">
            <div className="mb-1 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold">{mode.kind === "adjust" ? "Update stock" : "Transfer stock"}</h3>
                <p className="text-sm text-muted">
                  {mode.row.name} · {branch.name} has <b className="tnum text-fg">{mode.row.qty}</b>
                </p>
              </div>
              <button className="btn btn-quiet btn-icon btn-sm" onClick={() => setMode(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {mode.kind === "adjust" ? (
              <ActionForm action={adjustStock} className="mt-4 space-y-3" onSuccess={() => setTimeout(() => setMode(null), 700)}>
                <input type="hidden" name="product_id" value={mode.row.id} />
                <input type="hidden" name="branch_id" value={branch.id} />
                <fieldset className="flex gap-2">
                  <label className="chip has-[:checked]:bg-fg has-[:checked]:text-bg">
                    <input type="radio" name="mode" value="add" defaultChecked className="sr-only" /> Add or remove
                  </label>
                  <label className="chip has-[:checked]:bg-fg has-[:checked]:text-bg">
                    <input type="radio" name="mode" value="set" className="sr-only" /> Set exact count
                  </label>
                </fieldset>
                <Field label="Quantity" hint="Add: use a negative number to remove, like −2. Set: the real count on the shelf.">
                  <input className="input tnum" name="value" inputMode="numeric" required autoFocus />
                </Field>
                <Field label="Note (optional)">
                  <input className="input" name="note" placeholder="Supplier delivery, stock take, damaged…" />
                </Field>
                <SubmitButton className="btn btn-primary btn-lg w-full" pendingText="Saving…">
                  Save stock
                </SubmitButton>
              </ActionForm>
            ) : (
              <ActionForm action={transferStock} className="mt-4 space-y-3" onSuccess={() => setTimeout(() => setMode(null), 700)}>
                <input type="hidden" name="product_id" value={mode.row.id} />
                <input type="hidden" name="from_branch" value={branch.id} />
                <Field label="Send to">
                  <select className="select" name="to_branch" required defaultValue="">
                    <option value="" disabled>
                      Choose a branch
                    </option>
                    {otherBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={`How many (up to ${mode.row.qty})`}>
                  <input className="input tnum" name="qty" inputMode="numeric" required />
                </Field>
                <Field label="Note (optional)">
                  <input className="input" name="note" />
                </Field>
                <SubmitButton className="btn btn-primary btn-lg w-full" pendingText="Transferring…">
                  Transfer stock
                </SubmitButton>
              </ActionForm>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
