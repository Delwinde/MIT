import { requireUser, workBranch } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { RepairForm } from "@/components/repair-form";

export const metadata = { title: "New repair" };

export default async function NewRepair() {
  await requireUser();
  const [b, s] = await Promise.all([workBranch(), getSettings()]);
  return (
    <>
      <PageHeader title="New repair job" subtitle={`Will be logged at ${b.name}`} />
      <RepairForm currency={s.currency} />
    </>
  );
}
