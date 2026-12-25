import { redirect } from "next/navigation";
import { needsSetup } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { databaseUrl } from "@/lib/env";
import { AuthFrame } from "@/components/auth-frame";
import { DbError } from "@/components/db-error";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { setupAction } from "@/lib/actions/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create administrator" };

export default async function SetupPage() {
  if (!databaseUrl()) return <DbError missing />;
  let shopName = "Midtown Enterprise";
  let done = false;
  try {
    done = !(await needsSetup());
    if (!done) shopName = (await getSettings()).shopName;
  } catch (err: any) {
    return <DbError missing={false} message={err?.message} />;
  }
  if (done) redirect("/login");
  return (
    <AuthFrame shopName={shopName} title="Create the administrator" subtitle="This account manages branches, staff and settings. You only do this once.">
      <ActionForm action={setupAction}>
        <Field label="Shop name">
          <input className="input" name="shop_name" defaultValue={shopName} required />
        </Field>
        <Field label="Your name">
          <input className="input" name="name" autoComplete="name" required />
        </Field>
        <Field label="Email">
          <input className="input" name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label="Confirm password">
          <input className="input" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <SubmitButton className="btn btn-primary btn-lg w-full" pendingText="Creating…">
          Create account and continue
        </SubmitButton>
      </ActionForm>
    </AuthFrame>
  );
}
