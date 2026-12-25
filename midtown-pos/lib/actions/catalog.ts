"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, q1, tx } from "../db";
import { requireUser, workBranch } from "../auth";
import { fail, guard, int, num, round2, str, type ActionState } from "../validate";

export async function saveProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await guard(async () => {
    const user = await requireUser("admin", "manager");
    const id = int(fd, "id");
    const name = str(fd, "name", 200);
    const price = round2(num(fd, "price"));
    const cost = round2(num(fd, "cost"));
    if (!name) fail("Enter a product name.");
    if (price < 0 || cost < 0) fail("Prices can't be negative.");
    if (price <= 0) fail("Enter a selling price.");
    const row = [
      name,
      str(fd, "brand", 80),
      str(fd, "category", 80) || "Other",
      str(fd, "sku", 80),
      str(fd, "barcode", 80),
      cost,
      price,
      Math.max(0, int(fd, "reorder_level")),
    ];

    if (id) {
      const r = await q1(
        `UPDATE products SET name=$1, brand=$2, category=$3, sku=$4, barcode=$5, cost=$6, price=$7, reorder_level=$8
         WHERE id=$9 RETURNING id`,
        [...row, id],
      );
      if (!r) fail("That product no longer exists.");
    } else {
      const opening = Math.max(0, int(fd, "opening_stock"));
      const branch = await workBranch();
      await tx(async (c) => {
        const r = await c.query(
          `INSERT INTO products(name, brand, category, sku, barcode, cost, price, reorder_level)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          row,
        );
        const pid = r.rows[0].id as number;
        await c.query("INSERT INTO stock(product_id, branch_id, qty) VALUES ($1,$2,$3)", [pid, branch.id, opening]);
        if (opening > 0) {
          await c.query(
            "INSERT INTO stock_moves(product_id, branch_id, delta, reason, user_id, note) VALUES ($1,$2,$3,'receive',$4,'Opening stock')",
            [pid, branch.id, opening, user.id],
          );
        }
      });
    }
    return { ok: true } as const;
  });
  if (result && "ok" in result && result.ok) {
    revalidatePath("/", "layout");
    redirect("/products");
  }
  return result as ActionState;
}

export async function archiveProduct(fd: FormData) {
  await requireUser("admin", "manager");
  const id = int(fd, "id");
  const active = str(fd, "active", 5) === "true";
  if (id) await q("UPDATE products SET active = $2 WHERE id = $1", [id, active]);
  revalidatePath("/", "layout");
}

export async function saveCustomer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await guard(async () => {
    await requireUser();
    const id = int(fd, "id");
    const name = str(fd, "name", 120);
    if (!name) fail("Enter the customer's name.");
    const phone = str(fd, "phone", 40);
    const email = str(fd, "email", 160);
    if (id) await q("UPDATE customers SET name=$1, phone=$2, email=$3 WHERE id=$4", [name, phone, email, id]);
    else await q("INSERT INTO customers(name, phone, email) VALUES ($1,$2,$3)", [name, phone, email]);
    revalidatePath("/customers");
    return { ok: true, message: id ? "Customer updated." : "Customer added." } as const;
  });
  return result as ActionState;
}

/** Called from the POS to add a customer without leaving the sale. */
export async function quickAddCustomer(name: string, phone: string) {
  return guard(async () => {
    await requireUser();
    const n = name.trim().slice(0, 120);
    if (!n) fail("Enter the customer's name.");
    const r = await q1<{ id: number }>("INSERT INTO customers(name, phone) VALUES ($1,$2) RETURNING id", [
      n,
      phone.trim().slice(0, 40),
    ]);
    return { ok: true as const, id: r!.id, name: n };
  });
}

export async function searchCustomers(term: string) {
  await requireUser();
  const t = term.trim().slice(0, 60);
  const like = `%${t.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  return q<{ id: number; name: string; phone: string }>(
    `SELECT id, name, phone FROM customers
     WHERE $1 = '' OR name ILIKE $2 OR phone ILIKE $2
     ORDER BY created_at DESC LIMIT 8`,
    [t, like],
  );
}
