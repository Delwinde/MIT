import { UserPlus } from "lucide-react";
import { q } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL, ROLES, type Role } from "@/lib/constants";
import { saveUser, setUserActive } from "@/lib/actions/admin";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";
import { Led, PageHeader } from "@/components/ui";

export const metadata = { title: "Team" };
export const dynamic = "force-dynamic";

type U = { id: number; name: string; email: string; role: Role; branch_id: number | null; branch: string | null; active: boolean };

function UserFields({ u, branches }: { u?: U; branches: { id: number; name: string }[] }) {
  return (
    <>
      {u ? <input type="hidden" name="id" value={u.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <input className="input" name="name" defaultValue={u?.name} required />
        </Field>
        <Field label="Email (their login)">
          <input className="input" name="email" type="email" defaultValue={u?.email} required />
        </Field>
        <Field label="Role" hint="Cashiers sell and log repairs. Managers also manage stock, products, voids and reports for their branch.">
          <select className="select" name="role" defaultValue={u?.role ?? "cashier"}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Branch" hint="Not needed for administrators, who see every branch.">
          <select className="select" name="branch_id" defaultValue={u?.branch_id ?? ""}>
            <option value="">No branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={u ? "New password" : "Password"} hint={u ? "Leave blank to keep the current password. Changing it signs this person out everywhere." : "At least 8 characters."}>
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required={!u} />
        </Field>
      </div>
      <SubmitButton pendingText="Saving…">{u ? "Save changes" : "Add team member"}</SubmitButton>
    </>
  );
}

export default async function UsersPage() {
  const me = await requireUser("admin");
  const [users, branches] = await Promise.all([
    q<U>(`SELECT u.id, u.name, u.email, u.role, u.branch_id, b.name AS branch, u.active FROM users u LEFT JOIN branches b ON b.id = u.branch_id ORDER BY u.active DESC, u.role, u.name`),
    q<{ id: number; name: string }>("SELECT id, name FROM branches WHERE active ORDER BY name"),
  ]);
  return (
    <>
      <PageHeader title="Team" subtitle="Who can sign in, and what they can do." />
      <details className="panel mb-4 max-w-3xl">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold">
          <UserPlus size={17} /> Add a team member
        </summary>
        <div className="border-t border-line p-4">
          <ActionForm action={saveUser} resetOnSuccess>
            <UserFields branches={branches} />
          </ActionForm>
        </div>
      </details>
      <ul className="max-w-3xl space-y-3">
        {users.map((u) => (
          <li key={u.id}>
            <details className="panel">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {u.name} {u.id === me.id ? <span className="text-xs font-normal text-muted">(you)</span> : null}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {u.email} · {ROLE_LABEL[u.role]}
                    {u.branch ? ` · ${u.branch}` : u.role === "admin" ? " · All branches" : ""}
                  </p>
                </div>
                <Led tone={u.active ? "mint" : "grey"}>{u.active ? "Active" : "Disabled"}</Led>
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <ActionForm action={saveUser}>
                  <UserFields u={u} branches={branches} />
                </ActionForm>
                {u.id !== me.id ? (
                  <form action={setUserActive}>
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="active" value={String(!u.active)} />
                    <button className="btn btn-quiet btn-sm">{u.active ? "Disable sign-in" : "Enable sign-in"}</button>
                  </form>
                ) : null}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
