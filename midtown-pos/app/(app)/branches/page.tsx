import { Plus } from "lucide-react";
import { q } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { saveBranch, setBranchActive } from "@/lib/actions/admin";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { Led, PageHeader } from "@/components/ui";

export const metadata = { title: "Branches" };
export const dynamic = "force-dynamic";

function BranchFields({ b }: { b?: { id: number; name: string; code: string; address: string; phone: string } }) {
  return (
    <>
      {b ? <input type="hidden" name="id" value={b.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Branch name">
          <input className="input" name="name" defaultValue={b?.name} required />
        </Field>
        <Field label="Short code" hint="Letters and numbers, like MAIN.">
          <input className="input uppercase" name="code" defaultValue={b?.code} maxLength={12} required />
        </Field>
        <Field label="Address" hint="Shown on receipts.">
          <input className="input" name="address" defaultValue={b?.address} />
        </Field>
        <Field label="Phone" hint="Shown on receipts.">
          <input className="input" name="phone" inputMode="tel" defaultValue={b?.phone} />
        </Field>
      </div>
      <SubmitButton pendingText="Saving…">{b ? "Save branch" : "Add branch"}</SubmitButton>
    </>
  );
}

export default async function BranchesPage() {
  await requireUser("admin");
  const rows = await q<{ id: number; name: string; code: string; address: string; phone: string; active: boolean; staff: number; sales: number }>(
    `SELECT b.id, b.name, b.code, b.address, b.phone, b.active,
            (SELECT count(*)::int FROM users u WHERE u.branch_id = b.id AND u.active) AS staff,
            (SELECT count(*)::int FROM sales s WHERE s.branch_id = b.id AND s.status='completed') AS sales
     FROM branches b ORDER BY b.active DESC, b.name`,
  );
  return (
    <>
      <PageHeader title="Branches" subtitle="Each branch has its own stock, sales and repairs." />
      <details className="panel mb-4 max-w-3xl" open={rows.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold">
          <Plus size={17} /> Add a branch
        </summary>
        <div className="border-t border-line p-4">
          <ActionForm action={saveBranch} resetOnSuccess>
            <BranchFields />
          </ActionForm>
        </div>
      </details>
      <ul className="max-w-3xl space-y-3">
        {rows.map((b) => (
          <li key={b.id}>
            <details className="panel">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-semibold">
                    {b.name} <span className="text-sm font-normal text-muted">{b.code}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {b.staff} team {b.staff === 1 ? "member" : "members"} · {b.sales} sales
                  </p>
                </div>
                <Led tone={b.active ? "mint" : "grey"}>{b.active ? "Open" : "Closed"}</Led>
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <ActionForm action={saveBranch}>
                  <BranchFields b={b} />
                </ActionForm>
                <form action={setBranchActive}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="active" value={String(!b.active)} />
                  <button className="btn btn-quiet btn-sm">{b.active ? "Close this branch" : "Reopen this branch"}</button>
                  {b.active ? <span className="ml-2 text-xs text-muted">Closed branches keep their history but disappear from the till.</span> : null}
                </form>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
