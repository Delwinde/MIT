import { DatabaseZap } from "lucide-react";

export function DbError({ missing, message }: { missing: boolean; message?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="panel max-w-lg p-7">
        <span className="grid size-12 place-items-center rounded-2xl bg-amber-soft text-amber">
          <DatabaseZap size={24} />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold">
          {missing ? "Connect your database" : "Can't reach the database"}
        </h1>
        {missing ? (
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
            <li>
              In Vercel open your project → <b className="text-fg">Storage</b> → create or connect a Postgres database
              (Neon). This adds <code>DATABASE_URL</code> for you.
            </li>
            <li>
              Or open <b className="text-fg">Settings → Environment Variables</b> and add <code>DATABASE_URL</code> with
              your own connection string.
            </li>
            <li>
              <b className="text-fg">Redeploy</b>. The tables are created automatically.
            </li>
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted">
            The connection string is set but the database didn&apos;t answer. Check that it&apos;s correct, that the
            database is running, and that it allows connections from Vercel. Then reload this page.
          </p>
        )}
        {message && !missing ? (
          <pre className="mt-4 overflow-x-auto rounded-xl bg-surface2 p-3 text-xs text-muted">{message.slice(0, 300)}</pre>
        ) : null}
      </div>
    </main>
  );
}
