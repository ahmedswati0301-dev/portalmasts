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

## Tax Invoice database setup

Tax Invoices and their items use Supabase. Quotations, Delivery Notes, company settings, the Team list, OCR, PDF generation, and JSON import remain browser-side.

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the Supabase project's API settings. These are public client values; never put a `service_role` key in this app.
2. Enable Supabase Auth email/password sign-in and create the intended user in the Supabase dashboard. The app's Team page remains a local list; it does not grant invoice access.
3. Apply the reviewed two-table schema, owner-scoped RLS policies, and `save_invoice` transactional RPC through the project's Lovable database editor before using the invoice features. This repository's project rules require schema changes to be applied through Lovable rather than committing a migration file.
4. Start the app and sign in using the Auth account. The History page offers a non-destructive import for Tax Invoices previously stored in this browser; the local copies are retained.

Profit & Loss uses finalized Supabase Tax Invoices. VAT in the report is output VAT; the application does not record purchase input VAT, so cost including VAT is explicitly shown as unavailable. Historical invoice-level costs are retained until item cost prices are entered.
