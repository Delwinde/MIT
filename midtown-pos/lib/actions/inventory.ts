"use server";

import { revalidatePath } from "next/cache";
import { tx } from "../db";
import { assertBranchAccess, requireUser } from "../auth";
import { fail, guard, int, str, type ActionState } from "../validate";

export async function adjustStock(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return (await guard(async () => {
    const user = await requireUser("admin", "manager");
    const productId = int(fd, "product_id");
    const branchId = int(fd, "branch_id");
    const mode = str(fd, "mode", 5); // add | set
    const value = int(fd, "value");
    const note = str(fd, "note", 200);
    if (!productId || !branchId) fail("Missing product or branch.");
    if (!(await assertBranchAccess(user, branchId))) fail("You can't change stock for that branch.");
    if (mode === "add" && value === 0) fail("Enter how many units to add or remove.");
    if (mode === "set" && value < 0) fail("Stock can't be negative.");

    await tx(async (c) => {
      await c.query(
        "INSERT INTO stock(product_id, branch_id, qty) VALUES ($1,$2,0) ON CONFLICT DO NOTHING",
        [productId, branchId],
      );
      const cur = (
        await c.query("SELECT qty FROM stock WHERE product_id=$1 AND branch_id=$2 FOR UPDATE", [productId, branchId])
      ).rows[0].qty as number;
      const next = mode === "set" ? value : cur + value;
      if (next < 0) fail(`Only ${cur} in stock, so you can't remove ${-value}.`);
      const delta = next - cur;
      if (delta === 0) return;
      await c.query("UPDATE stock SET qty=$3 WHERE product_id=$1 AND branch_id=$2", [productId, branchId, next]);
      await c.query(
        "INSERT INTO stock_moves(product_id, branch_id, delta, reason, user_id, note) VALUES ($1,$2,$3,$4,$5,$6)",
        [productId, branchId, delta, delta > 0 && mode === "add" ? "receive" : "adjust", user.id, note],
      );
    });
    revalidatePath("/inventory");
    revalidatePath("/");
    return { ok: true, message: "Stock updated." } as const;
  })) as ActionState;
}

export async function transferStock(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return (await guard(async () => {
    const user = await requireUser("admin", "manager");
    const productId = int(fd, "product_id");
    const from = int(fd, "from_branch");
    const to = int(fd, "to_branch");
    const qty = int(fd, "qty");
    const note = str(fd, "note", 200);
    if (!productId || !from || !to) fail("Choose a product and a destination branch.");
    if (from === to) fail("Choose a different branch to send stock to.");
    if (qty <= 0) fail("Enter how many units to transfer.");
    if (!(await assertBranchAccess(user, from))) fail("You can only send stock from your own branch.");
    if (!(await assertBranchAccess({ ...user, role: "admin" }, to))) fail("That destination branch doesn't exist.");

    await tx(async (c) => {
      const r = await c.query(
        "UPDATE stock SET qty = qty - $3 WHERE product_id=$1 AND branch_id=$2 AND qty >= $3 RETURNING qty",
        [productId, from, qty],
      );
      if (!r.rowCount) fail("Not enough stock at this branch to send that many.");
      await c.query(
        `INSERT INTO stock(product_id, branch_id, qty) VALUES ($1,$2,$3)
         ON CONFLICT (product_id, branch_id) DO UPDATE SET qty = stock.qty + EXCLUDED.qty`,
        [productId, to, qty],
      );
      const t = await c.query(
        "INSERT INTO transfers(product_id, from_branch, to_branch, qty, user_id, note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
        [productId, from, to, qty, user.id, note],
      );
      const tid = t.rows[0].id as number;
      await c.query(
        "INSERT INTO stock_moves(product_id, branch_id, delta, reason, ref_id, user_id, note) VALUES ($1,$2,$3,'transfer_out',$4,$5,$6)",
        [productId, from, -qty, tid, user.id, note],
      );
      await c.query(
        "INSERT INTO stock_moves(product_id, branch_id, delta, reason, ref_id, user_id, note) VALUES ($1,$2,$3,'transfer_in',$4,$5,$6)",
        [productId, to, qty, tid, user.id, note],
      );
    });
    revalidatePath("/inventory");
    return { ok: true, message: "Transfer complete." } as const;
  })) as ActionState;
}
