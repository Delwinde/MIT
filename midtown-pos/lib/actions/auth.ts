"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, q1, tx } from "../db";
import { clientIp, endSession, getUser, listBranches, needsSetup, startSession } from "../auth";
import { BRANCH_COOKIE } from "../session";
import { guard, str, fail, type ActionState } from "../validate";

// Used to spend the same time on unknown emails as on wrong passwords.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8e1Yq5pQ5k1y9Vb0xj0pB3zKJ8nqJi";

const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 25;

function safeNext(v: string) {
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/login") ? v : "/";
}

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await guard(async () => {
    const email = str(fd, "email", 200).toLowerCase();
    const password = String(fd.get("password") ?? "");
    if (!email || !password) fail("Enter your email and password.");

    const ip = await clientIp();
    const recent = await q1<{ by_email: number; by_ip: number }>(
      `SELECT
         count(*) FILTER (WHERE email = $1)::int AS by_email,
         count(*) FILTER (WHERE ip <> '' AND ip = $2)::int AS by_ip
       FROM login_attempts
       WHERE ok = false AND created_at > now() - interval '15 minutes'`,
      [email, ip],
    );
    if ((recent?.by_email ?? 0) >= MAX_FAILS_PER_EMAIL || (recent?.by_ip ?? 0) >= MAX_FAILS_PER_IP) {
      fail("Too many failed attempts. Wait 15 minutes and try again.");
    }

    const user = await q1<{ id: number; password_hash: string; active: boolean }>(
      "SELECT id, password_hash, active FROM users WHERE lower(email) = $1",
      [email],
    );
    const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok || !user.active) {
      await q("INSERT INTO login_attempts(email, ip, ok) VALUES ($1,$2,false)", [email, ip]);
      fail("Email or password is incorrect.");
    }
    await q("INSERT INTO login_attempts(email, ip, ok) VALUES ($1,$2,true)", [email, ip]);
    // keep the table small
    await q("DELETE FROM login_attempts WHERE created_at < now() - interval '2 days'");
    await startSession(user.id, user.password_hash);
    return { ok: true } as const;
  });
  if (result && "ok" in result && result.ok) redirect(safeNext(str(fd, "next", 300)));
  return result as ActionState;
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

/** First-run: only works while there are no users at all. */
export async function setupAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const result = await guard(async () => {
    const name = str(fd, "name", 100);
    const email = str(fd, "email", 200).toLowerCase();
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    const shop = str(fd, "shop_name", 120);
    if (!name) fail("Enter your name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("Enter a valid email address.");
    if (password.length < 8) fail("Use a password with at least 8 characters.");
    if (password !== confirm) fail("The two passwords don't match.");

    const hash = await bcrypt.hash(password, 10);
    const id = await tx(async (c) => {
      await c.query("LOCK TABLE users IN EXCLUSIVE MODE");
      const n = (await c.query("SELECT count(*)::int AS n FROM users")).rows[0].n;
      if (n > 0) fail("Setup is already complete. Sign in instead.");
      const r = await c.query(
        "INSERT INTO users(name, email, password_hash, role) VALUES ($1,$2,$3,'admin') RETURNING id",
        [name, email, hash],
      );
      if (shop) await c.query("UPDATE settings SET value = $1 WHERE key = 'shop_name'", [shop]);
      return r.rows[0].id as number;
    });
    await startSession(id, hash);
    return { ok: true } as const;
  });
  if (result && "ok" in result && result.ok) redirect("/");
  return result as ActionState;
}

export async function switchBranchAction(fd: FormData) {
  const user = await getUser();
  if (!user || user.role !== "admin") return;
  const v = str(fd, "branch", 10);
  const branches = await listBranches();
  const jar = await cookies();
  if (v !== "all" && !branches.some((b) => b.active && String(b.id) === v)) return;
  jar.set(BRANCH_COOKIE, v, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 90 });
  revalidatePath("/", "layout");
}

export async function setupAvailable() {
  return needsSetup();
}
