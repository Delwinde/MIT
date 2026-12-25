import { databaseUrl } from "@/lib/env";
import { q1 } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Public, secret-free status check: /api/health */
export async function GET() {
  if (!databaseUrl()) {
    return Response.json({ ok: false, database: "not configured", hint: "Set DATABASE_URL" }, { status: 503 });
  }
  try {
    await q1("SELECT 1");
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json({ ok: false, database: "unreachable" }, { status: 503 });
  }
}
