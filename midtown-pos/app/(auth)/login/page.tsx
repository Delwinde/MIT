import { redirect } from "next/navigation";
import { getUser, needsSetup } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { databaseUrl } from "@/lib/env";
import { AuthFrame } from "@/components/auth-frame";
import { DbError } from "@/components/db-error";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!databaseUrl()) return <DbError missing />;
  let settings;
  let signedIn = false;
  let setup = false;
  try {
    signedIn = !!(await getUser());
    if (!signedIn) setup = await needsSetup();
    if (!signedIn && !setup) settings = await getSettings();
  } catch (err: any) {
    return <DbError missing={false} message={err?.message} />;
  }
  if (signedIn) redirect("/");
  if (setup) redirect("/setup");
  const { next } = await searchParams;
  return (
    <AuthFrame shopName={settings!.shopName} title="Welcome back" subtitle="Sign in to open the till.">
      <LoginForm next={next ?? ""} />
    </AuthFrame>
  );
}
