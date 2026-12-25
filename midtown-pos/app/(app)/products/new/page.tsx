import { requireUser, workBranch } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "@/components/product-form";

export const metadata = { title: "Add product" };

export default async function NewProduct() {
  await requireUser("admin", "manager");
  const [b, s] = await Promise.all([workBranch(), getSettings()]);
  return (
    <>
      <PageHeader title="Add product" />
      <ProductForm branchName={b.name} currency={s.currency} />
    </>
  );
}
