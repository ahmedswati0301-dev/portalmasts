# Pixel Perfect Paper Studio

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://pixel-perfect-paper-studio.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/291c6b5b-a45c-40d2-89dd-f4359d15b753).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Authentication and company access

The app uses Supabase Auth sessions for Google OAuth and email/password signup/login. The company-auth migration is specifically bound to the already-registered initial admin's Auth UUID. It aborts if that exact account is missing and never promotes another account based on signup order. All other existing accounts and all signups after migration remain pending members until approved. Pending, rejected, suspended, or unverifiable accounts are blocked from application pages. Database permissions are enforced independently by RLS and the administrator RPCs.

1. Set `VITE_SUPABASE_URL=https://vnetjcbnapccflrhgypr.supabase.co` and the project's public `VITE_SUPABASE_ANON_KEY` in `.env.local` and your deployment environment. Never put a service-role key or Google client secret in frontend code or `VITE_*` variables.
2. In Supabase Dashboard → Authentication → Providers, enable Email and Password. Set the project Site URL and add `http://127.0.0.1:8080/login` (and `http://localhost:8080/login` if you use that host) plus the exact production URL `https://<your-production-host>/login` to the Auth redirect URL allowlist. Add each actual preview hostname explicitly when needed; avoid broad wildcard redirects.
3. Review [`supabase/migrations/20261204000000_company_auth_approval.sql`](./supabase/migrations/20261204000000_company_auth_approval.sql). It requires the exact designated Auth user to exist, otherwise it aborts. It requires the existing invoice tables and RLS to be enabled, assigns existing invoices to the company while retaining `owner_id`, and uses a transaction-scoped advisory lock for signup handling. SECURITY DEFINER functions are owned by `postgres`, use an empty `search_path`, and have restricted execution grants.
4. Do not execute the migration until you have explicitly approved it and reviewed a backup/rollback plan. This repository does not connect to or alter any former Lovable-managed database. The migration is prepared for the standalone Supabase project only.
5. After the approved migration is applied, the explicitly designated existing Auth user is the approved admin; current and future other users remain pending. The migration and Auth trigger create company/profile/membership state transactionally. No client-side role assignment is trusted.
6. Confirm the UUID in the migration belongs to the intended account before applying. If it is absent, the migration aborts and no account receives admin access.
7. In Supabase Dashboard → API Settings, ensure `public` is included in the exposed schemas. The migration sends `NOTIFY pgrst, 'reload schema'`; if the RPC still returns 404 afterward, verify the deployed function signature and schema exposure.

### Google OAuth configuration

1. In Google Cloud Console, create an OAuth 2.0 Client ID with application type **Web application**.
2. Add these **Authorized JavaScript origins**:
   - `http://127.0.0.1:8080`
   - `http://localhost:8080` (if you use that host)
   - `https://<your-production-host>`
   - Add the exact origin for each deployed preview environment you intend to use.
3. Add this **Authorized redirect URI** (Google returns to Supabase, not directly to the app):
   - `https://vnetjcbnapccflrhgypr.supabase.co/auth/v1/callback`
4. In Supabase Dashboard → Authentication → Providers → Google, enable Google and enter the Google **Client ID** and **Client secret**. Keep the secret only in the Supabase Dashboard. Save the provider settings.
5. In Supabase Dashboard → Authentication → URL Configuration, set the Site URL to the production app origin and allow the local and production app callback URLs listed above. The app uses `${window.location.origin}/login` for OAuth and password-reset returns; this workspace's Vite configuration serves locally on port `8080`.

### Invoice-operation safety gate

The initial company authorization migration intentionally revokes invoice table grants and any pre-existing `save_invoice` execute grant. The invoice CRUD and corrective migrations restore the company-checked RPC and company-wide table access while keeping RLS enabled. [`20261204050000_restore_save_invoice_rpc.sql`](./supabase/migrations/20261204050000_restore_save_invoice_rpc.sql) safely reinstalls the RPC, verifies the expected invoice schema, foreign keys, and RLS policies, grants execution only to `authenticated`, and reloads the PostgREST schema cache. Apply and verify migrations against the standalone Supabase project before setting `VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED=true`.

The invoice RPC is limited to the deployed columns supplied for `invoices` and `invoice_items`. The schema does not include invoice numbers, customer phone, freeform reference, payment terms, currency, or an item-order column; these values cannot be persisted by this RPC. It also does not store a separate subtotal, VAT rate, or item line total. The frontend derives subtotal and VAT rate from invoice items and the stored VAT amount, and defaults the displayed currency to AED.

Separately, the existing P&L invoice-link functions in `20261204020000_restore_invoice_access_and_profit_loss.sql` still read `invoices.invoice_number` and `invoices.subtotal`, which are absent from the supplied invoice schema. This corrective RPC does not alter those P&L functions; invoice-to-P&L linking needs a separate schema-compatible correction.

The local [`20261204040000_create_profit_loss_tables.sql`](./supabase/migrations/20261204040000_create_profit_loss_tables.sql) is create-only and intentionally aborts if either P&L table already exists. Check the migration history and table state before applying pending migrations; do not apply that file to a database where the P&L tables already exist. The existing browser-side quotation and delivery-note storage is unchanged.

The Team screen now lists Supabase company accounts; pending requests are returned only to an admin. Team action RPCs validate admin role in the database; hiding controls in the UI is not the security boundary.
The disposable-database assertions are in [`supabase/tests/company_access.test.sql`](./supabase/tests/company_access.test.sql); they verify anonymous RPC denial, least-privilege invoice grants, pending/rejected/suspended isolation, invoice save/edit/delete, linked and manual Profit & Loss records, customer TRN handling, duplicate-link prevention, and shared company visibility. To verify the designated existing admin, run [`supabase/tests/existing_auth_users.setup.sql`](./supabase/tests/existing_auth_users.setup.sql) in a fresh disposable project before applying the migrations, then run [`supabase/tests/existing_auth_users.test.sql`](./supabase/tests/existing_auth_users.test.sql) and `company_access.test.sql` afterward. The setup uses synthetic Auth rows and must never be run against production.

### Environment validation and diagnostics

- Local development: keep the two public Supabase variables in `.env.local`; `npm run db:check` loads Vite's `.env`, `.env.local`, and development-mode variants without printing the key. Use `npm run db:check -- --mode production` or `--mode preview` to validate mode-specific local env files.
- Vercel: add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED=false` in Project Settings → Environment Variables for Production, Preview, and Development. Vite embeds `VITE_*` values at build time, so redeploy after changing them. From a linked project, validate each Vercel environment without writing its values to disk:
  - `vercel env run -e production -- npm run db:check -- --mode production`
  - `vercel env run -e preview -- npm run db:check -- --mode preview`
  - `vercel env run -- npm run db:check -- --mode development`
- `db:check` initializes the Supabase JS client and makes a real request to the approved project's Auth health endpoint. It does **not** query invoice tables. Database-query and RLS status are explicitly reported as not tested until the owner approves the deployed schema and policies.
- `src/types/database.ts` is a manually maintained interface for the proposed migration, not schema generated from or verified against the deployed database.

The internal Profit & Loss ledger is company-scoped and stores record headers plus normalized cost items. [`20261204020000_restore_invoice_access_and_profit_loss.sql`](./supabase/migrations/20261204020000_restore_invoice_access_and_profit_loss.sql) creates or repairs the expected schema, including customer TRN, 5% cost VAT calculations, approved-company RLS, and uniqueness for linked invoices. Its RPC returns finalized invoice fields needed to start linked records; manual records remain unlinked. Linked invoice revenue uses the invoice subtotal before output VAT, matching existing reporting. Cost entries, cost VAT, profit and margin remain internal and are not rendered in customer-facing documents or PDFs.

The existing invoice-derived Profit & Loss analytics and exports remain based on finalized Supabase Tax Invoices. Their VAT is output VAT; purchase input VAT is unknown there, so cost including input VAT remains unavailable in those legacy analytics.

## Productivity and reporting

- Use **Ctrl+K** for global document search, **Ctrl+N** to start a document, **Ctrl+S** to save, and **Ctrl+P** to open the PDF workflow. The keyboard icon in the header lists shortcuts.
- Theme preference, search recents, temporary form drafts, notifications, and quotation / delivery-note version history are stored through the browser storage service.
- Autosave only keeps a local recovery copy. It never submits or finalizes an invoice; invoice records are written to Supabase only through the explicit Save action.
- Financial Reports and financial Excel/PDF exports are calculated from finalized Supabase invoices and invoice items. Draft and cancelled invoices are excluded. Invoice-register exports omit internal costs; cost data is limited to internal profitability and cost-versus-revenue reports.
- Invoice version history is intentionally not stored until a secure database-backed strategy is designed.
