"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { collectRepair } from "@/lib/actions/repairs";
import { PAYMENT_METHODS } from "@/lib/constants";
import { useMoney } from "@/components/settings-context";

export function CollectPanel({ id, charge, deposit }: { id: number; charge: number; deposit: number }) {
  const router = useRouter();
  const money = useMoney();
  const [method, setMethod] = useState<string>("Cash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const balance = Math.max(0, charge - deposit);

  async function go() {
    setBusy(true);
    setError("");
    const res = await collectRepair(id, method);
    if (res.ok && res.saleId) router.push(`/sales/${res.saleId}?new=1`);
    else {
      setBusy(false);
      setError(res.error ?? "Couldn't record the payment.");
    }
  }

  return (
    <section className="panel mb-5 max-w-3xl p-5">
      <h2 className="font-display text-xl font-semibold">Collect and pay</h2>
      {charge > 0 ? (
        <dl className="tnum mt-3 grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted">Total charge</dt>
          <dd className="text-right">{money(charge)}</dd>
          <dt className="text-muted">Deposit paid</dt>
          <dd className="text-right">− {money(deposit)}</dd>
          <dt className="pt-1 font-semibold">Balance due</dt>
          <dd className="pt-1 text-right font-display text-xl font-semibold">{money(balance)}</dd>
        </dl>
      ) : (
        <p className="mt-2 text-sm text-muted">Save a final cost (or estimate) first, then collect payment here.</p>
      )}
      {charge > 0 ? (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.map((m) => (
              <button key={m} className="chip" aria-pressed={method === m} onClick={() => setMethod(m)}>
                {m}
              </button>
            ))}
          </div>
          {error ? <p role="alert" className="mt-3 text-sm text-rose">{error}</p> : null}
          <button className="btn btn-primary btn-lg mt-4" onClick={go} disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : null} Mark collected and print receipt
          </button>
        </>
      ) : null}
    </section>
  );
}
