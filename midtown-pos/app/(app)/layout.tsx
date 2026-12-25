import { redirect } from "next/navigation";
import { getScope, getUser, needsSetup } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { databaseUrl } from "@/lib/env";
import { Shell } from "@/components/shell";
import { SettingsProvider } from "@/components/settings-context";
import { DbError } from "@/components/db-error";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!databaseUrl()) return <DbError missing />;

  let user, setup;
  try {
    user = await getUser();
    if (!user) setup = await needsSetup();
  } catch (err: any) {
    return <DbError missing={false} message={err?.message} />;
  }
  if (!user) redirect(setup ? "/setup" : "/login");

  const [scope, settings] = await Promise.all([getScope(), getSettings()]);

  return (
    <SettingsProvider currency={settings.currency} timezone={settings.timezone}>
      <Shell
        user={{ name: user.name, role: user.role }}
        shopName={settings.shopName}
        branchName={scope.branch?.name ?? null}
        branches={scope.branches.map((b) => ({ id: b.id, name: b.name }))}
        currentBranch={scope.branchId}
      >
        {children}
      </Shell>
    </SettingsProvider>
  );
}
