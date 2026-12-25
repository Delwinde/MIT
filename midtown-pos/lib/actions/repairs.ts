"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q1, tx } from "../db";
import { assertBranchAccess, requireUser, workBranch } from "../auth";
import { PAYMENT_METHODS, REPAIR_STATUSES } from "../constants";
import { fail, guard, int, num, round2, str, type ActionState } from "../validate";

export async function saveRepair(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await guard(async () => {
    const user = await requireUser();
    const id = int(fd, "id");
    const customer = str(fd, "customer_name", 120);
    const device = str(fd, "device", 160);
    if (!customer) fail("Enter the customer's name.");
    if (!device) fail("Enter the device (brand and model).");
    const status = str(fd, "status", 30);
    if (!REPAIR_STATUSES.includes(status as never) || status === "Collected") fail("Choose a valid status.");
    const phone = str(fd, "phone", 40);
    const vals = {
      serial: str(fd, "serial", 80),
      issue: str(fd, "issue", 1000),
      estimate: round2(Math.max(0, num(fd, "estimate"))),
      deposit: round2(Math.max(0, num(fd, "deposit"))),
      final_cost: round2(Math.max(0, num(fd, "final_cost"))),
      parts_cost: round2(Math.max(0, num(fd, "parts_cost"))),
      notes: str(fd, "notes", 1000),
    };

    await tx(async (c) => {
      let customerId: number | null = null;
      if (phone) {
        const ex = await c.query("SELECT id FROM customers WHERE phone=$1 LIMIT 1", [phone]);
        customerId = ex.rows[0]?.id ?? (await c.query("INSERT INTO customers(name, phone) VALUES ($1,$2) RETURNING id", [customer, phone])).rows[0].id;
      }
      if (id) {
        const cur = (await c.query("SELECT branch_id, status FROM repairs WHERE id=$1 FOR UPDATE", [id])).rows[0];
        if (!cur) fail("That repair job no longer exists.");
        if (cur.status === "Collected") fail("This job was already collected and can't be edited.");
        if (!(await assertBranchAccess(user, cur.branch_id))) fail("That job belongs to another branch.");
        await c.query(
          `UPDATE repairs SET customer_id=$1, customer_name=$2, phone=$3, device=$4, serial=$5, issue=$6, status=$7,
             estimate=$8, deposit=$9, final_cost=$10, parts_cost=$11, notes=$12, updated_at=now() WHERE id=$13`,
          [customerId, customer, phone, device, vals.serial, vals.issue, status, vals.estimate, vals.deposit, vals.final_cost, vals.parts_cost, vals.notes, id],
        );
      } else {
        const branch = await workBranch();
        if (!(await assertBranchAccess(user, branch.id))) fail("You can't create jobs for that branch.");
        await c.query(
          `INSERT INTO repairs(branch_id, customer_id, customer_name, phone, device, serial, issue, status,
             estimate, deposit, final_cost, parts_cost, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [branch.id, customerId, customer, phone, device, vals.serial, vals.issue, status, vals.estimate, vals.deposit, vals.final_cost, vals.parts_cost, vals.notes, user.id],
        );
      }
    });
    return { ok: true } as const;
  });
  if (result && "ok" in result && result.ok) {
    revalidatePath("/repairs");
    revalidatePath("/");
    redirect("/repairs");
  }
  return result as ActionState;
}

export async function collectRepair(repairId: number, method: string): Promise<{ ok: boolean; error?: string; saleId?: number }> {
  return (await guard(async () => {
    const user = await requireUser();
    const m = PAYMENT_METHODS.find((x) => x === method);
    if (!m) fail("Choose a payment method.");
    const saleId = await tx(async (c) => {
      const r = (await c.query("SELECT * FROM repairs WHERE id=$1 FOR UPDATE", [repairId])).rows[0];
      if (!r) fail("Repair job not found.");
      if (r.status === "Collected") fail("This job was already collected.");
      if (!(await assertBranchAccess(user, r.branch_id))) fail("That job belongs to another branch.");
      const charge = Number(r.final_cost) > 0 ? Number(r.final_cost) : Number(r.estimate);
      if (charge <= 0) fail("Enter the final cost before collecting payment.");
      const deposit = Number(r.deposit);
      const balance = round2(Math.max(0, charge - deposit));
      const note = `Repair #${r.id}${deposit > 0 ? ` · deposit ${deposit.toFixed(2)} paid earlier, balance ${balance.toFixed(2)} collected` : ""}`;
      const s = await c.query(
        `INSERT INTO sales(branch_id, user_id, customer_id, customer_name, payment_method, subtotal, discount, tax, total, tendered, note)
         VALUES ($1,$2,$3,$4,$5,$6,0,0,$6,$6,$7) RETURNING id`,
        [r.branch_id, user.id, r.customer_id, r.customer_name, m, charge, note],
      );
      const id = s.rows[0].id as number;
      await c.query(
        "INSERT INTO sale_items(sale_id, product_id, name, category, qty, unit_price, unit_cost) VALUES ($1,NULL,$2,'Repair',1,$3,$4)",
        [id, `Repair #${r.id} – ${r.device}`, charge, r.parts_cost],
      );
      await c.query("UPDATE repairs SET status='Collected', sale_id=$2, updated_at=now() WHERE id=$1", [repairId, id]);
      return id;
    });
    revalidatePath("/", "layout");
    return { ok: true, saleId } as const;
  })) as { ok: boolean; error?: string; saleId?: number };
}

export async function deleteRepair(fd: FormData) {
  const user = await requireUser("admin", "manager");
  const id = int(fd, "id");
  const r = await q1<{ branch_id: number; status: string }>("SELECT branch_id, status FROM repairs WHERE id=$1", [id]);
  if (!r || r.status === "Collected") return;
  if (!(await assertBranchAccess(user, r.branch_id))) return;
  await q1("DELETE FROM repairs WHERE id=$1", [id]);
  revalidatePath("/repairs");
  redirect("/repairs");
}
