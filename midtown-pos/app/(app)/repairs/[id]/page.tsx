import Link from "next/link";
import { notFound } from "next/navigation";
import { q1 } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/format";
import { deleteRepair } from "@/lib/actions/repairs";
import { Led, PageHeader, repairTone } from "@/components/ui";
import { RepairForm } from "@/components/repair-form";
import { CollectPanel } from "./collect-panel";

export const metadata = { title: "Repair job" };
export const dynamic = "force-dynamic";

export default async function RepairPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!Number.isInteger(Number(id))) notFound();
  const r = await q1<any>("SELECT r.*, b.name AS branch_name FROM repairs r JOIN branches b ON b.id = r.branch_id WHERE r.id = $1", [Number(id)]);
  if (!r || (user.role !== "admin" && r.branch_id !== user.branch_id)) notFound();
  const s = await getSettings();
  const collected = r.status === "Collected";
  const charge = r.final_cost > 0 ? r.final_cost : r.estimate;

  return (
    <>
      <PageHeader
        title={`Repair #${r.id}`}
        subtitle={
          <>
            {r.branch_name} · received {fmtDateTime(r.created_at, s.timezone)}
          </>
        }
        actions={
          <>
            <Led tone={repairTone(r.status)}>{r.status}</Led>
            {collected && r.sale_id ? (
              <Link href={`/sales/${r.sale_id}`} className="btn btn-quiet">
                View receipt
              </Link>
            ) : null}
            {!collected && user.role !== "cashier" ? (
              <form action={deleteRepair}>
                <input type="hidden" name="id" value={r.id} />
                <button className="btn btn-danger">Delete job</button>
              </form>
            ) : null}
          </>
        }
      />
      {!collected ? <CollectPanel id={r.id} charge={charge} deposit={r.deposit} /> : null}
      {collected ? <p className="mb-4 text-sm text-muted">This job was collected and paid, so it can no longer be edited.</p> : null}
      <RepairForm v={r} currency={s.currency} readOnly={collected} />
    </>
  );
}
