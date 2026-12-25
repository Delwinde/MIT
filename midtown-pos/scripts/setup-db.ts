/**
 * Runs during `npm run build` (and therefore on every Vercel deploy):
 * creates/updates tables and seeds the first administrator if ADMIN_* are set.
 * The same setup also runs lazily at runtime, so a failure here never blocks a deploy.
 */
import { databaseUrl } from "../lib/env";
import { closePool, ensureReady } from "../lib/db";

async function main() {
  if (!databaseUrl()) {
    console.warn(
      "\n[setup-db] No DATABASE_URL found – skipping database setup.\n" +
        "          Add a Postgres database in Vercel (Storage tab) or set DATABASE_URL, then redeploy.\n",
    );
    return;
  }
  await ensureReady();
  console.log("[setup-db] Database is ready.");
}

main()
  .catch((err) => {
    console.warn("[setup-db] Could not prepare the database during build:", err?.message ?? err);
    console.warn("[setup-db] The app will retry automatically when it starts.");
  })
  .finally(async () => {
    await closePool().catch(() => {});
    process.exit(0);
  });
