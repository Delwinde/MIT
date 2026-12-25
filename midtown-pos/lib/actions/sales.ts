"use server";

import { revalidatePath } from "next/cache";
import { q, q1, tx } from "../db";
import { assertBranchAccess, requireUser } from "../auth";
import { getSettings } from "../settings";
import { PAYMENT_METHODS } from "../constants";
import { fail, guard, round2 } from "../validate";

export type SaleInput = {
  branchId: number;
  items: { productId: number | null; name: string; qty: number; unitPrice: number }[];
  discount: number;
  paymentMethod: string;
  tendered: number;
  customerId: number | null;
  customerName: string;
  note: string;
};

type Result = { ok: true; saleId: number } | { ok: false; error: string };

export async function createSale(input: SaleInput): Promise<Result> {
  return (await guard(async () => {
    const user = await requireUser();
    const settings = await getSettings();

    const branchId = Math.trunc(Number(input.branchId));
    if (!Number.isFinite(branchId) || !(await assertBranchAccess(user, branchId))) {
      fail("You can't sell from that branch.");
    }
    if (!Array.isArray(input.items) || input.items.length === 0) fail("The cart is empty.");
    if (input.items.length > 100) fail("A sale can have at most 100 lines.");
    const method = PAYMENT_METHODS.find((m) => m === input.paymentMethod);
    if (!method) fail("Choose a payment method.");

    // Merge repeated products into one line; keep custom lines separate.
    type Line = { productId: number | null; name: string; qty: number; price: number; cost: number; category: string };
    const merged = new Map<string, { productId: number | null; name: string; qty: number; price: number }>();
    for (const [i, it] of input.items.entries()) {
      const qty = Math.trunc(Number(it.qty));
      if (!Number.isFinite(qty) || qty < 1 || qty > 9999) fail("Quantities must be whole numbers from 1 to 9999.");
      const key = it.productId ? `p${it.productId}` : `c${i}`;
      const prev = merged.get(key);
      if (prev) prev.qty += qty;
      else merged.set(key, { productId: it.productId ? Math.trunc(Number(it.productId)) : null, name: String(it.name ?? "").trim().slice(0, 200), qty, price: Number(it.unitPrice) });
    }

    const ids = [...merged.values()].filter((l) => l.productId).map((l) => l.productId!);
    const prodRows = ids.length
      ? await q<{ id: number; name: string; category: string; cost: number; price: number; active: boolean }>(
          "SELECT id, name, category, cost, price, active FROM products WHERE id = ANY($1::int[])",
          [ids],
        )
      : [];
    const byId = new Map(prodRows.map((p) => [p.id, p]));

    const lines: Line[] = [];
    for (const l of merged.values()) {
      if (l.productId) {
        const p = byId.get(l.productId);
        if (!p || !p.active) fail(`"${l.name || "A product"}" is no longer available.`);
        // Only managers and administrators may change a product's price at the till.
        const canOverride = user.role !== "cashier";
        const price = canOverride && Number.isFinite(l.price) && l.price >= 0 ? l.price : p.price;
        lines.push({ productId: p.id, name: p.name, qty: l.qty, price: round2(price), cost: p.cost, category: p.category });
      } else {
        if (!l.name) fail("Give each custom item a description.");
        if (!Number.isFinite(l.price) || l.price <= 0 || l.price > 100_000_000) fail(`Enter a valid price for "${l.name}".`);
        lines.push({ productId: null, name: l.name, qty: l.qty, price: round2(l.price), cost: 0, category: "Service" });
      }
    }

    const subtotal = round2(lines.reduce((s, l) => s + l.price * l.qty, 0));
    const discount = round2(Math.min(Math.max(Number(input.discount) || 0, 0), subtotal));
    if (user.role === "cashier" && subtotal > 0 && (discount / subtotal) * 100 > settings.maxCashierDiscount + 1e-9) {
      fail(`Cashiers can give up to ${settings.maxCashierDiscount}% off. Ask a manager for a bigger discount.`);
    }
    const taxable = round2(subtotal - discount);
    const rate = settings.taxRate / 100;
    const tax = settings.pricesIncludeTax ? round2(taxable - taxable / (1 + rate)) : round2(taxable * rate);
    const total = settings.pricesIncludeTax ? taxable : round2(taxable + tax);

    let tendered = round2(Number(input.tendered) || 0);
    if (method === "Cash") {
      if (tendered === 0) tendered = total;
      if (tendered + 1e-9 < total) fail("The cash received is less than the total.");
    } else tendered = total;

    let customerId: number | null = null;
    let customerName = String(input.customerName ?? "").trim().slice(0, 120);
    if (input.customerId) {
      const c = await q1<{ id: number; name: string }>("SELECT id, name FROM customers WHERE id=$1", [
        Math.trunc(Number(input.customerId)),
      ]);
      if (c) {
        customerId = c.id;
        customerName = c.name;
      }
    }

    const saleId = await tx(async (c) => {
      const s = await c.query(
        `INSERT INTO sales(branch_id, user_id, customer_id, customer_name, payment_method, subtotal, discount, tax, total, tendered, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [branchId, user.id, customerId, customerName, method, subtotal, discount, tax, total, tendered, String(input.note ?? "").trim().slice(0, 300)],
      );
      const id = s.rows[0].id as number;
      // lock stock rows in a fixed order so two tills can't deadlock
      const sorted = [...lines].sort((a, b) => (a.productId ?? 0) - (b.productId ?? 0));
      for (const l of sorted) {
        if (l.productId) {
          const r = await c.query(
            "UPDATE stock SET qty = qty - $3 WHERE product_id=$1 AND branch_id=$2 AND qty >= $3 RETURNING qty",
            [l.productId, branchId, l.qty],
          );
          if (!r.rowCount) fail(`Not enough stock for "${l.name}" at this branch.`);
          await c.query(
            "INSERT INTO stock_moves(product_id, branch_id, delta, reason, ref_id, user_id) VALUES ($1,$2,$3,'sale',$4,$5)",
            [l.productId, branchId, -l.qty, id, user.id],
          );
        }
        await c.query(
          "INSERT INTO sale_items(sale_id, product_id, name, category, qty, unit_price, unit_cost) VALUES ($1,$2,$3,$4,$5,$6,$7)",
          [id, l.productId, l.name, l.category, l.qty, l.price, l.cost],
        );
      }
      return id;
    });
    revalidatePath("/", "layout");
    return { ok: true as const, saleId };
  })) as Result;
}


export async function voidSale(saleId: number): Promise<{ ok: boolean; error?: string }> {
  return (await guard(async () => {
    const user = await requireUser("admin", "manager");
    await tx(async (c) => {
      const s = (await c.query("SELECT id, branch_id, status FROM sales WHERE id=$1 FOR UPDATE", [saleId])).rows[0];
      if (!s) fail("Sale not found.");
      if (s.status === "voided") fail("This sale is already voided.");
      if (user.role !== "admin" && s.branch_id !== user.branch_id) fail("You can only void sales from your own branch.");
      await c.query("UPDATE sales SET status='voided', voided_at=now(), voided_by=$2 WHERE id=$1", [saleId, user.id]);
      const items = (await c.query("SELECT product_id, qty FROM sale_items WHERE sale_id=$1 AND product_id IS NOT NULL", [saleId])).rows;
      for (const it of items) {
        await c.query(
          `INSERT INTO stock(product_id, branch_id, qty) VALUES ($1,$2,$3)
           ON CONFLICT (product_id, branch_id) DO UPDATE SET qty = stock.qty + EXCLUDED.qty`,
          [it.product_id, s.branch_id, it.qty],
        );
        await c.query(
          "INSERT INTO stock_moves(product_id, branch_id, delta, reason, ref_id, user_id, note) VALUES ($1,$2,$3,'void',$4,$5,'Sale voided')",
          [it.product_id, s.branch_id, it.qty, saleId, user.id],
        );
      }
      await c.query("UPDATE repairs SET status='Ready', sale_id=NULL, updated_at=now() WHERE sale_id=$1", [saleId]);
    });
    revalidatePath("/", "layout");
    return { ok: true } as const;
  })) as { ok: boolean; error?: string };
}
