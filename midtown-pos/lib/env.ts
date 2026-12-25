import { createHash } from "node:crypto";

/** First non-empty value among the names Vercel / Neon / Supabase commonly use. */
export function databaseUrl(): string | undefined {
  const names = [
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_PRISMA_URL",
    "DATABASE_URL_UNPOOLED",
    "POSTGRES_URL_NON_POOLING",
  ];
  for (const n of names) {
    const v = process.env[n]?.trim();
    if (v) return v;
  }
  return undefined;
}

/**
 * Secret for signing session cookies. Prefer AUTH_SECRET; otherwise derive a
 * stable secret from the database URL (which already contains a password).
 */
export function authSecret(): Uint8Array {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit && explicit.length >= 16) return new TextEncoder().encode(explicit);
  const base = databaseUrl() ?? "midtown-pos-dev-only-secret-change-me";
  return new TextEncoder().encode(createHash("sha256").update("midtown-pos:session:" + base).digest("hex"));
}

export const defaults = {
  shopName: process.env.SHOP_NAME?.trim() || "Midtown Enterprise",
  currency: (process.env.DEFAULT_CURRENCY?.trim() || "USD").toUpperCase(),
  timezone: process.env.DEFAULT_TIMEZONE?.trim() || "UTC",
  taxRate: Number(process.env.DEFAULT_TAX_RATE ?? 0) || 0,
};
