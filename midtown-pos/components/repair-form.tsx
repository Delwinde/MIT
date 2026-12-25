"use client";

import { saveRepair } from "@/lib/actions/repairs";
import { REPAIR_STATUSES } from "@/lib/constants";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";

export type RepairValues = {
  id?: number;
  customer_name?: string;
  phone?: string;
  device?: string;
  serial?: string;
  issue?: string;
  status?: string;
  estimate?: number;
  deposit?: number;
  final_cost?: number;
  parts_cost?: number;
  notes?: string;
};

const money = (n?: number) => (n ? String(n) : "");

export function RepairForm({ v = {}, currency, readOnly = false }: { v?: RepairValues; currency: string; readOnly?: boolean }) {
  const statuses = REPAIR_STATUSES.filter((s) => s !== "Collected");
  return (
    <ActionForm action={saveRepair} className="panel max-w-3xl space-y-5 p-5 md:p-6">
      <fieldset disabled={readOnly} className="space-y-5">
        {v.id ? <input type="hidden" name="id" value={v.id} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name">
            <input className="input" name="customer_name" defaultValue={v.customer_name} required autoFocus={!v.id} />
          </Field>
          <Field label="Phone" hint="Used to find this customer next time.">
            <input className="input" name="phone" inputMode="tel" defaultValue={v.phone} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Device" hint="Brand and model.">
            <input className="input" name="device" defaultValue={v.device} placeholder="Dell Latitude 5420" required />
          </Field>
          <Field label="Serial number">
            <input className="input" name="serial" defaultValue={v.serial} />
          </Field>
        </div>
        <Field label="What's wrong">
          <textarea className="textarea" name="issue" defaultValue={v.issue} placeholder="Won't power on, cracked screen, slow, no wifi…" />
        </Field>
        <Field label="Status">
          <select className="select" name="status" defaultValue={v.status && v.status !== "Collected" ? v.status : "Received"}>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Estimate (${currency})`}>
            <input className="input tnum" name="estimate" inputMode="decimal" defaultValue={money(v.estimate)} />
          </Field>
          <Field label={`Deposit taken (${currency})`}>
            <input className="input tnum" name="deposit" inputMode="decimal" defaultValue={money(v.deposit)} />
          </Field>
          <Field label={`Final cost (${currency})`} hint="What the customer pays in total. Set this when the work is done.">
            <input className="input tnum" name="final_cost" inputMode="decimal" defaultValue={money(v.final_cost)} />
          </Field>
          <Field label={`Parts cost (${currency})`} hint="What the parts cost you. Used for profit.">
            <input className="input tnum" name="parts_cost" inputMode="decimal" defaultValue={money(v.parts_cost)} />
          </Field>
        </div>
        <Field label="Internal notes">
          <textarea className="textarea" name="notes" defaultValue={v.notes} />
        </Field>
        {!readOnly ? (
          <SubmitButton className="btn btn-primary btn-lg" pendingText="Saving…">
            {v.id ? "Save changes" : "Create job"}
          </SubmitButton>
        ) : null}
      </fieldset>
    </ActionForm>
  );
}
