import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { q, q1 } from "./db";
import { BRANCH_COOKIE, SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session";
import type { Role } from "./constants";

export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
  branch_id: number | null;
};

export type Branch = {
  id: number;
  name: string;
  code: string;
  address: string;
  phone: string;
  active: boolean;
};

export const fingerprint = (passwordHash: string) =>
  createHash("sha256").update(passwordHash).digest("hex").slice(0, 12);

export async function startSession(userId: number, passwordHash: string) {
  const token = await signSession(userId, fingerprint(passwordHash));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(BRANCH_COOKIE);
}

/** The signed-in user, re-checked against the database on every request. */
export const getUser = cache(async (): Promise<User | null> => {
  const jar = await cookies();
  const claims = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const u = await q1<User & { active: boolean; password_hash: string }>(
    "SELECT id, name, email, role, branch_id, active, password_hash FROM users WHERE id = $1",
    [claims.uid],
  );
  if (!u || !u.active || fingerprint(u.password_hash) !== claims.ph) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, branch_id: u.branch_id };
});

export async function requireUser(...roles: Role[]): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect("/?denied=1");
  return user;
}

export async function needsSetup(): Promise<boolean> {
  const r = await q1<{ n: number }>("SELECT count(*)::int AS n FROM users");
  return (r?.n ?? 0) === 0;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
}

// ───────────────────────────── branches ─────────────────────────────

export const listBranches = cache(async (): Promise<Branch[]> =>
  q<Branch>("SELECT id, name, code, address, phone, active FROM branches ORDER BY active DESC, name"),
);

export type Scope = {
  /** null = all branches (administrators only) */
  branchId: number | null;
  branch: Branch | null;
  branches: Branch[];
};

/** Which branch's data the user is looking at right now. */
export const getScope = cache(async (): Promise<Scope> => {
  const user = await requireUser();
  const all = await listBranches();
  const active = all.filter((b) => b.active);
  if (user.role !== "admin") {
    const own = all.find((b) => b.id === user.branch_id) ?? active[0] ?? null;
    return { branchId: own?.id ?? null, branch: own, branches: own ? [own] : [] };
  }
  const raw = (await cookies()).get(BRANCH_COOKIE)?.value;
  const picked = raw && raw !== "all" ? active.find((b) => b.id === Number(raw)) : undefined;
  if (picked) return { branchId: picked.id, branch: picked, branches: active };
  return { branchId: null, branch: null, branches: active };
});

/** A concrete branch for operations that must happen somewhere (selling, receiving stock). */
export async function workBranch(): Promise<Branch> {
  const s = await getScope();
  // "All branches" view: operate on the oldest (main) branch, never an arbitrary one.
  const b = s.branch ?? [...s.branches].sort((a, c) => a.id - c.id)[0];
  if (!b) redirect("/branches");
  return b;
}

/** Throws unless the user may act on the given branch. */
export async function assertBranchAccess(user: User, branchId: number) {
  if (user.role === "admin") {
    const b = await q1<{ active: boolean }>("SELECT active FROM branches WHERE id = $1", [branchId]);
    return !!b;
  }
  return user.branch_id === branchId;
}
