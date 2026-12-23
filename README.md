# MASTS Document Studio

A React document application using the owner's standalone Supabase project for Tax Invoice and Profit & Loss persistence. Quotations, delivery notes, and company settings remain in browser storage.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Authentication and company access

The app uses Supabase Auth sessions for Google OAuth and email/password signup/login. Invoice authorization uses the isolated `public.document_studio_profiles` table so existing `public.profiles` data and signup triggers remain untouched. The company-auth migration initially assigns the selected existing Auth UUID as admin. After applying `20261204070000_first_signin_admin_bootstrap.sql`, the first eligible sign-in becomes the sole approved admin in the default company, and the previous default-company admin is demoted to member. Rejected or suspended accounts and users in another company cannot claim this one-time promotion. Apply that migration before the intended admin signs in; later sign-ins cannot change the admin. Database permissions are enforced independently by RLS and the administrator RPCs.

1. Set `VITE_SUPABASE_URL=https://<project-ref>.supabase.co` and that project's public `VITE_SUPABASE_ANON_KEY` in `.env.local` and your deployment environment. Never put a service-role key or Google client secret in frontend code or `VITE_*` variables.
2. In Supabase Dashboard → Authentication → Providers, enable Email and Password. Set the project Site URL and add `http://127.0.0.1:8080/login` (and `http://localhost:8080/login` if you use that host) plus the exact production URL `https://<your-production-host>/login` to the Auth redirect URL allowlist. Add each actual preview hostname explicitly when needed; avoid broad wildcard redirects.
3. This migration chain adds the Document Studio schema to the selected standalone project. It was checked to contain unrelated `account_data`, `profiles`, and `welcome_bonus_claims` tables; the migrations leave those tables and their data untouched. Apply `20261203000000_create_invoice_core.sql` first; it aborts rather than overwriting existing invoice tables. The company-auth migration uses the selected, existing Auth user's UUID as the initial admin and aborts if that account is missing. Apply `20261204070000_first_signin_admin_bootstrap.sql` before the intended first sign-in if admin access should transfer to that account.
4. Review and apply the ordered migrations in `supabase/migrations/`, then record each successful version in Supabase migration history. The chain creates isolated Document Studio auth/member tables and does not connect to or alter any former Lovable-managed database.
5. Before the first-sign-in bootstrap migration is applied, the designated Auth user is the approved admin. After it is applied, the first eligible sign-in from the default company becomes its sole approved admin, replacing that initial assignment once. Rejected and suspended accounts remain blocked. Company membership and access are enforced by database functions and RLS, not client-side role assignment.
6. In Supabase Dashboard → API Settings, ensure `public` is included in the exposed schemas. The invoice migration notifies PostgREST to reload its schema cache.

### Google OAuth configuration

1. In Google Cloud Console, create an OAuth 2.0 Client ID with application type **Web application**.
2. Add these **Authorized JavaScript origins**:
   - `http://127.0.0.1:8080`
   - `http://localhost:8080` (if you use that host)
   - `https://<your-production-host>`
   - Add the exact origin for each deployed preview environment you intend to use.
3. Add this **Authorized redirect URI** (Google returns to Supabase, not directly to the app):
   - `https://<project-ref>.supabase.co/auth/v1/callback`
4. In Supabase Dashboard → Authentication → Providers → Google, enable Google and enter the Google **Client ID** and **Client secret**. Keep the secret only in the Supabase Dashboard. Save the provider settings.
5. In Supabase Dashboard → Authentication → URL Configuration, set the Site URL to the production app origin and allow the local and production app callback URLs listed above. The app uses `${window.location.origin}/login` for OAuth and password-reset returns; this workspace's Vite configuration serves locally on port `8080`.

### Google Analytics via Tag Manager

The app loads the Google Tag Manager container `GTM-KFKCP92Q` on every route. Configure and publish a Google Analytics 4 tag in that GTM container to collect analytics; loading the container alone does not confirm that analytics events are configured or being received.

### Invoice-operation safety gate

The initial company authorization migration intentionally revokes invoice table grants and any pre-existing `save_invoice` execute grant. The invoice CRUD and corrective migrations restore the company-checked RPC and company-wide table access while keeping RLS enabled. [`20261204050000_restore_save_invoice_rpc.sql`](./supabase/migrations/20261204050000_restore_save_invoice_rpc.sql) safely reinstalls the RPC, verifies the expected invoice schema, foreign keys, and RLS policies, grants execution only to `authenticated`, and reloads the PostgREST schema cache. Apply and verify migrations against the standalone Supabase project before setting `VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED=true`.

[`20261204060000_invoice_persistence_and_numbering.sql`](./supabase/migrations/20261204060000_invoice_persistence_and_numbering.sql) is the final invoice migration. It persists invoice number, customer contact details, payment terms, reference, currency, subtotal/VAT fields and item costs; reserves sequential numbers transactionally; soft-deletes invoices; and synchronizes finalized invoice revenue and item costs to the Profit & Loss ledger. Source-linked item costs remain controlled by their invoice; additional ledger costs remain editable. Invoice saves and soft deletes are authenticated RPCs. The migration retains the existing company membership checks and RLS, keeps serial reservations after deletion, and does not add a discount field or change document/PDF calculations.

The earlier `20261204040000_create_profit_loss_tables.sql` is now a compatibility check because the preceding P&L migrations already create those tables. It verifies they exist with RLS enabled and does not create duplicates. The existing browser-side quotation and delivery-note storage is unchanged.

The Team screen now lists Supabase company accounts; pending requests are returned only to an admin. Team action RPCs validate admin role in the database; hiding controls in the UI is not the security boundary.
The disposable-database assertions are in [`supabase/tests/company_access.test.sql`](./supabase/tests/company_access.test.sql); they verify anonymous RPC denial, least-privilege invoice grants, pending/rejected/suspended isolation, invoice save/edit/soft-delete, linked and manual Profit & Loss records, customer TRN handling, duplicate-link prevention, and shared company visibility. [`supabase/tests/first_signin_admin.test.sql`](./supabase/tests/first_signin_admin.test.sql) verifies that rejected users cannot claim admin, the first eligible sign-in becomes sole admin, and later sign-ins cannot replace it. For the Auth fixture, run the baseline migration, then [`supabase/tests/existing_auth_users.setup.sql`](./supabase/tests/existing_auth_users.setup.sql) in a fresh disposable project before the company-auth migration; run the remaining migrations and tests afterward. The setup uses synthetic Auth rows and must never be run against production.

### Environment validation and diagnostics

- Local development: keep the two public Supabase variables in `.env.local`; `npm run db:check` loads Vite's `.env`, `.env.local`, and development-mode variants without printing the key. Use `npm run db:check -- --mode production` or `--mode preview` to validate mode-specific local env files.
- Vercel: add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED=false` in Project Settings → Environment Variables for Production, Preview, and Development. Vite embeds `VITE_*` values at build time, so redeploy after changing them. From a linked project, validate each Vercel environment without writing its values to disk:
  - `vercel env run -e production -- npm run db:check -- --mode production`
  - `vercel env run -e preview -- npm run db:check -- --mode preview`
  - `vercel env run -- npm run db:check -- --mode development`
- `db:check` initializes the Supabase JS client and makes a real request to the approved project's Auth health endpoint. It does **not** query invoice tables. Database-query and RLS status are explicitly reported as not tested until the owner approves the deployed schema and policies.
- `src/types/database.ts` is a manually maintained interface for the proposed migration, not schema generated from or verified against the deployed database.

### Purchase-order AI extraction

- Purchase-order extraction uses Gemini through the server-side Lovable AI Gateway. Set `LOVABLE_API_KEY` in `.env.local` for local development and in the server environment for each deployment, then restart or redeploy. Never use a `VITE_*` variable or commit the key.
- Image files are sent to the AI Gateway for vision extraction. PDFs are read in the browser (including OCR for scanned pages), and the resulting text is sent to the server for AI extraction. The gateway key is used only by the server.

### Portal Assistant

- The authenticated Portal Assistant explains portal features and workflows using the server-side Lovable AI Gateway. It verifies the user's Supabase session and approved company membership before answering.
- Users can type commands such as “Open GRN & Invoices” to navigate directly without waiting for an AI reply. Informational answers are kept brief and may include safe, validated buttons that open the relevant portal page.
- The assistant is read-only and has no access to company records or portal actions. Do not share passwords, API keys, or sensitive customer information in chat. Configure `LOVABLE_API_KEY` only as a server environment variable; Supabase URL and public anon key must also be configured for server-side membership verification.

The internal Profit & Loss ledger is company-scoped and stores record headers plus normalized cost items. Linked invoice revenue uses invoice subtotal before output VAT, matching existing reporting. Item costs are synchronized as internal ledger costs and are not rendered in customer-facing documents or PDFs. The database continues to calculate 5% cost VAT, profit, and margin using the existing ledger rules.

The existing invoice-derived Profit & Loss analytics and exports remain based on finalized Supabase Tax Invoices. Their VAT is output VAT; purchase input VAT is unknown there, so cost including input VAT remains unavailable in those legacy analytics.

Daily Tasks are stored in the standalone Supabase project. Spreadsheet edits are written when **Save changes** is clicked. A daily `pg_cron` job permanently deletes task rows more than seven days after creation; expired rows may remain until the next daily run.

## Productivity and reporting

- Use **Ctrl+K** for global document search, **Ctrl+N** to start a document, **Ctrl+S** to save, and **Ctrl+P** to open the PDF workflow. The keyboard icon in the header lists shortcuts.
- Quotations support an optional item margin: select any items or **Select all items**, enter a percentage, and apply it to their current unit prices. The adjusted prices are saved and shown as normal unit prices; the margin control itself is not part of the customer document.
- From a quotation, delivery note, or tax invoice, use the **Create …** actions to make a separate document of either other type. Customer, items, PO/reference, payment terms, VAT, currency, and notes are copied where applicable; the source stays unchanged. The new document opens for review with a new number and current date. Converted tax invoices start as drafts and are not saved or finalized until the user clicks **Save**.
- Theme preference, search recents, temporary form drafts, notifications, and quotation / delivery-note version history are stored through the browser storage service.
- **WhatsApp PDF** shares the PDF and prepared message through the browser's native file-sharing menu when supported; choose WhatsApp to open a ready-to-send chat. If unsupported, WhatsApp Web opens and the downloaded PDF must be attached manually. A normal browser link cannot attach local files inside WhatsApp Web.
- Autosave only keeps a local recovery copy. It never submits or finalizes an invoice; invoice records are written to Supabase only through the explicit Save action.
- Financial Reports and financial Excel/PDF exports are calculated from finalized Supabase invoices and invoice items. Draft and cancelled invoices are excluded. Invoice-register exports omit internal costs; cost data is limited to internal profitability and cost-versus-revenue reports.
- Invoice version history is intentionally not stored until a secure database-backed strategy is designed.
