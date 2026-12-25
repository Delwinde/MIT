"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { q, q1 } from "../db";
import { requireUser } from "../auth";
import { ROLES, type Role } from "../constants";
import { fail, guard, int, num, str, type ActionState } from "../validate";

export async function saveBranch(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return (await guard(async () => {
    await requireUser("admin");
    const id = int(fd, "id");
    const name = str(fd, "name", 100);
    const code = str(fd, "code", 12).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!name) fail("Enter the branch name.");
    if (!code) fail("Enter a short branch code, like MAIN or DTWN.");
    const address = str(fd, "address", 200);
    const phone = str(fd, "phone", 40);
    if (id) await q("UPDATE branches SET name=$1, code=$2, address=$3, phone=$4 WHERE id=$5", [name, code, address, phone, id]);
    else await q("INSERT INTO branches(name, code, address, phone) VALUES ($1,$2,$3,$4)", [name, code, address, phone]);
    revalidatePath("/", "layout");
    return { ok: true, message: id ? "Branch updated." : "Branch added." } as const;
  })) as ActionState;
}

export async function setBranchActive(fd: FormData) {
  await requireUser("admin");
  const id = int(fd, "id");
  const active = str(fd, "active", 5) === "true";
  if (!active) {
    const n = await q1<{ n: number }>("SELECT count(*)::int AS n FROM branches WHERE active AND id <> $1", [id]);
    if (!n || n.n < 1) return; // always keep one branch open
  }
  await q("UPDATE branches SET active=$2 WHERE id=$1", [id, active]);
  revalidatePath("/", "layout");
}

export async function saveUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return (await guard(async () => {
    const me = await requireUser("admin");
    const id = int(fd, "id");
    const name = str(fd, "name", 100);
    const email = str(fd, "email", 200).toLowerCase();
    const role = str(fd, "role", 10) as Role;
    const branchId = int(fd, "branch_id") || null;
    const password = String(fd.get("password") ?? "");
    if (!name) fail("Enter the person's name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("Enter a valid email address.");
    if (!ROLES.includes(role)) fail("Choose a role.");
    if (role !== "admin" && !branchId) fail("Choose the branch this person works at.");
    if (!id && password.length < 8) fail("Set a password with at least 8 characters.");
    if (id && password && password.length < 8) fail("Use a password with at least 8 characters, or leave it blank to keep the current one.");
    if (id === me.id && role !== "admin") fail("You can't remove your own administrator role.");

    const branch = role === "admin" ? null : branchId;
    if (id) {
      if (password) {
        const hash = await bcrypt.hash(password, 10);
        await q("UPDATE users SET name=$1, email=$2, role=$3, branch_id=$4, password_hash=$5 WHERE id=$6", [name, email, role, branch, hash, id]);
      } else {
        await q("UPDATE users SET name=$1, email=$2, role=$3, branch_id=$4 WHERE id=$5", [name, email, role, branch, id]);
      }
    } else {
      const hash = await bcrypt.hash(password, 10);
      await q("INSERT INTO users(name, email, password_hash, role, branch_id) VALUES ($1,$2,$3,$4,$5)", [name, email, hash, role, branch]);
    }
    revalidatePath("/users");
    return { ok: true, message: id ? "User updated." : "User added." } as const;
  })) as ActionState;
}

export async function setUserActive(fd: FormData) {
  const me = await requireUser("admin");
  const id = int(fd, "id");
  const active = str(fd, "active", 5) === "true";
  if (id === me.id) return;
  if (!active) {
    const target = await q1<{ role: string }>("SELECT role FROM users WHERE id=$1", [id]);
    if (target?.role === "admin") {
      const n = await q1<{ n: number }>("SELECT count(*)::int AS n FROM users WHERE role='admin' AND active AND id<>$1", [id]);
      if (!n || n.n < 1) return;
    }
  }
  await q("UPDATE users SET active=$2 WHERE id=$1", [id, active]);
  revalidatePath("/users");
}

export async function saveSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return (await guard(async () => {
    await requireUser("admin");
    const currency = str(fd, "currency", 3).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) fail("Enter a 3-letter currency code, like USD, EUR, GBP or KES.");
    try {
      new Intl.NumberFormat("en", { style: "currency", currency });
    } catch {
      fail(`"${currency}" isn't a recognised currency code.`);
    }
    const timezone = str(fd, "timezone", 60) || "UTC";
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
    } catch {
      fail(`"${timezone}" isn't a recognised timezone. Try something like Africa/Nairobi or America/New_York.`);
    }
    const taxRate = num(fd, "tax_rate");
    if (taxRate < 0 || taxRate > 100) fail("The tax rate must be between 0 and 100.");
    const maxDisc = num(fd, "max_cashier_discount");
    if (maxDisc < 0 || maxDisc > 100) fail("The cashier discount limit must be between 0 and 100.");
    const shop = str(fd, "shop_name", 120);
    if (!shop) fail("Enter your shop name.");

    const entries: Record<string, string> = {
      shop_name: shop,
      currency,
      timezone,
      tax_rate: String(taxRate),
      prices_include_tax: fd.get("prices_include_tax") ? "true" : "false",
      receipt_footer: str(fd, "receipt_footer", 300),
      max_cashier_discount: String(maxDisc),
      warranty_note: str(fd, "warranty_note", 300),
    };
    for (const [k, v] of Object.entries(entries)) {
      await q("INSERT INTO settings(key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [k, v]);
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Settings saved." } as const;
  })) as ActionState;
}
