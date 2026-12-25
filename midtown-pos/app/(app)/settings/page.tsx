import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { saveSettings } from "@/lib/actions/admin";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const CURRENCIES = ["USD", "EUR", "GBP", "KES", "UGX", "TZS", "NGN", "GHS", "ZAR", "INR", "LKR", "PKR", "BDT", "AED", "SAR", "CAD", "AUD", "PHP", "IDR", "MYR"];

export default async function SettingsPage() {
  await requireUser("admin");
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Settings" subtitle="Applies to every branch." />
      <ActionForm action={saveSettings} className="panel max-w-3xl space-y-5 p-5 md:p-6">
        <Field label="Shop name" hint="Shown on receipts and the sign-in page.">
          <input className="input" name="shop_name" defaultValue={s.shopName} required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Currency" hint="A 3-letter code, like USD or KES.">
            <input className="input uppercase" name="currency" list="currencies" defaultValue={s.currency} maxLength={3} required />
          </Field>
          <Field label="Timezone" hint="Decides where “today” starts. Example: Africa/Nairobi, America/New_York, Asia/Colombo.">
            <input className="input" name="timezone" defaultValue={s.timezone} required />
          </Field>
        </div>
        <datalist id="currencies">
          {CURRENCIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tax rate (%)" hint="Use 0 if you don't charge tax at the till.">
            <input className="input tnum" name="tax_rate" inputMode="decimal" defaultValue={s.taxRate} />
          </Field>
          <Field label="Cashier discount limit (%)" hint="The most a cashier can take off a sale without a manager.">
            <input className="input tnum" name="max_cashier_discount" inputMode="decimal" defaultValue={s.maxCashierDiscount} />
          </Field>
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="prices_include_tax" defaultChecked={s.pricesIncludeTax} className="mt-1 size-4 accent-[var(--primary)]" />
          <span className="text-sm">
            <b>Prices already include tax</b>
            <span className="block text-muted">Tax is then shown inside the total instead of added on top.</span>
          </span>
        </label>
        <Field label="Receipt footer">
          <input className="input" name="receipt_footer" defaultValue={s.receiptFooter} />
        </Field>
        <Field label="Warranty or returns note" hint="Printed under the footer, like “Laptops carry a 12-month warranty.”">
          <input className="input" name="warranty_note" defaultValue={s.warrantyNote} />
        </Field>
        <SubmitButton className="btn btn-primary btn-lg" pendingText="Saving…">
          Save settings
        </SubmitButton>
      </ActionForm>
    </>
  );
}
