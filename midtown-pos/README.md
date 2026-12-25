# Midtown POS

A modern, mobile-friendly point of sale for a computer shop with several branches: laptops, accessories, converters, spare parts and repairs.

- **Sell** at the counter or on a phone: product grid, barcode scanning, discounts, tax, cash change, receipts you can print or share.
- **Branches**: every branch has its own stock, sales and repair jobs. Move stock between branches. Admins see one branch or all of them.
- **Roles**: Administrator, Branch manager, Cashier, each with the right level of access.
- **Repairs**: job tickets from "Received" to "Collected", deposits, parts cost, and one-tap payment that becomes a normal sale.
- **Reports**: revenue, profit, best sellers, categories, payment methods, staff, branches, CSV export.
- **Installs on a phone** like an app (see "Use it on a phone").

Built with Next.js 16, React 19, Tailwind CSS 4 and PostgreSQL. Runs on Vercel with any Postgres database (Neon, Supabase, Vercel Postgres, your own).

---

## Deploy on Vercel

You only need to connect a database. Everything else has a safe default.

1. **Put the code on GitHub.** Create a new private repository and push this folder to it.
2. **Import it in Vercel.** Vercel dashboard → *Add New… → Project* → pick the repository. Leave the framework as *Next.js*. Don't deploy yet.
3. **Connect a database.** In the project open the **Storage** tab → *Create Database* → **Neon (Postgres)** → connect it to this project for Production, Preview and Development. Vercel adds `DATABASE_URL` for you.
   Already have a Postgres database? Skip this and add `DATABASE_URL` yourself in step 4.
4. **Add the optional variables** (Project → *Settings → Environment Variables*):

   | Variable | Needed? | What it does |
   |---|---|---|
   | `DATABASE_URL` | **Yes** (Neon integration sets it) | Postgres connection string. The app also understands `POSTGRES_URL`, `POSTGRES_PRISMA_URL` and the `*_UNPOOLED` / `*_NON_POOLING` variants. |
   | `AUTH_SECRET` | Recommended | Signs login cookies. 32+ random characters: run `openssl rand -base64 32`. If you leave it out, one is derived from `DATABASE_URL`. |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Optional | Creates the first administrator during deploy. Leave them out and the first visitor sees a "Create the administrator" screen instead. Use a password of 8+ characters. |
   | `SHOP_NAME` | Optional | First-run shop name (default "Midtown Enterprise"). |
   | `DEFAULT_CURRENCY` | Optional | First-run currency code, e.g. `USD`, `KES`, `LKR` (default `USD`). |
   | `DEFAULT_TIMEZONE` | Optional | First-run timezone, e.g. `Africa/Nairobi` (default `UTC`). |
   | `DEFAULT_TAX_RATE` | Optional | First-run tax percentage (default `0`). |
   | `SEED_DEMO_DATA` | Optional | `true` loads sample branches and products so you can try the app. Leave empty for a real shop. |
   | `DB_POOL_MAX` | Optional | Max database connections per server instance (default `4`). |

   The first-run values only apply once. After that, change them in the app under **Settings**.

   Prefer the command line? `cp .env.example .env.production.local`, fill it in, then run `bash scripts/push-env-to-vercel.sh` (needs the Vercel CLI, `vercel login` and `vercel link`).
5. **Deploy.** The build creates the database tables automatically (and runs again safely on every deploy).
6. **Open your site.** If you set `ADMIN_EMAIL`/`ADMIN_PASSWORD`, sign in with them. Otherwise create the administrator on the screen that appears, **right away**, because until it exists anyone who finds the URL could do it.
7. **Set up the shop:** *Settings* (currency, tax, timezone), *Branches*, *Team*, then *Products* and opening stock.

Check the connection any time at `https://your-site/api/health`.

**Tip:** in Vercel, set the function region (*Settings → Functions*) near your database region to keep the till fast.

## Roles

| | Administrator | Branch manager | Cashier |
|---|---|---|---|
| Sell, take payment, print receipts | All branches | Own branch | Own branch |
| Log and update repairs | ✓ | ✓ | ✓ |
| Customers | ✓ | ✓ | ✓ |
| Change a price at the till | ✓ | ✓ | – |
| Discount | Any | Any | Up to the limit set in Settings |
| Void a sale | ✓ | Own branch | – |
| Products, receive and transfer stock | ✓ | Own branch | View only |
| Reports and CSV export | All branches | Own branch | – |
| Branches, team, settings | ✓ | – | – |

## Use it on a phone

Open the site on the phone, then:
- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** menu → *Install app* (or *Add to Home screen*).

It opens full screen like an app. It needs an internet connection to sell; if the signal drops, the current cart is kept on the device so nothing is lost.

## Run it on your computer

```bash
cp .env.example .env.local      # set DATABASE_URL (a local or free Neon database is fine)
npm install
npm run dev                     # http://localhost:3000
```

Tables are created automatically on first start. Set `SEED_DEMO_DATA=true` for sample data.

## Good to know

- **Money and stock stay correct:** totals, tax and stock are calculated on the server, stock can't go below zero, and each sale, void and transfer is one atomic database transaction. Every stock change is kept in a ledger.
- **Security:** passwords are hashed (bcrypt), sessions are signed, HTTP-only cookies that stop working the moment a user is disabled or their password changes, and sign-in attempts are rate-limited. Every page and action re-checks the user's role on the server.
- **Backups:** your data lives in your Postgres database. Turn on backups or point-in-time restore with your provider (Neon has this built in), and export sales to CSV from *Reports*.
- **Receipts:** *Print* uses the browser's print dialog (works with normal and 80 mm thermal printers). *Share* sends the receipt as text through WhatsApp, SMS or email.
- **Currency:** one currency per installation (change it in Settings).
- **Not included yet:** offline selling, card-terminal integration, purchase orders and supplier tracking.

## Troubleshooting

- **"Connect your database" screen:** `DATABASE_URL` isn't set for this deployment. Add it (or connect Neon under *Storage*) and redeploy.
- **"Can't reach the database":** the connection string is wrong, the database is paused, or it blocks outside connections. For Neon use the *pooled* connection string.
- **Build log says "No DATABASE_URL found":** the app will still deploy and set itself up on first visit once the variable exists.
- **Locked out:** after 5 wrong passwords an email is paused for 15 minutes. An administrator can reset any password under *Team*. If you lose the only admin login, set `ADMIN_EMAIL`/`ADMIN_PASSWORD` on a **fresh** database, or update the user's `password_hash` in the database with a bcrypt hash.
