import { unstable_rethrow } from "next/navigation";

export type ActionState = { ok?: boolean; error?: string; message?: string } | null;

export class UserError extends Error {}

export const str = (fd: FormData, key: string, max = 200) =>
  String(fd.get(key) ?? "")
    .trim()
    .slice(0, max);

export const num = (fd: FormData, key: string) => {
  const v = parseFloat(String(fd.get(key) ?? "").replace(/,/g, ""));
  return Number.isFinite(v) ? v : 0;
};

export const int = (fd: FormData, key: string) => Math.trunc(num(fd, key));

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function fail(message: string): never {
  throw new UserError(message);
}

/** Wraps an action body: turns UserError / known DB errors into form messages. */
export async function guard<T extends ActionState | { ok: false; error: string } | { ok: true }>(
  fn: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (err: any) {
    unstable_rethrow(err); // lets redirect() / notFound() through
    if (err instanceof UserError) return { ok: false, error: err.message };
    if (err?.code === "23505") return { ok: false, error: "That value is already in use (SKU, barcode, email or code)." };
    if (err?.code === "23514") return { ok: false, error: "That would make a quantity negative." };
    if (err?.name === "DatabaseNotConfiguredError")
      return { ok: false, error: "The database is not connected. Set DATABASE_URL and redeploy." };
    console.error("[action error]", err);
    return { ok: false, error: "Something went wrong. Try again, and check the server logs if it keeps happening." };
  }
}
