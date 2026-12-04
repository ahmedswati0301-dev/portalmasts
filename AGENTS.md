<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Supabase is the only database backend for Document Studio and is hosted in the owner's standalone Supabase project, configured through environment variables. Tax Invoices and Invoice Items use this project; Quotations, Delivery Notes, and Company Settings remain in localStorage. Do not extend database persistence to unrelated modules without separate approval.
- Do not connect to, query, migrate, or modify the previous Lovable-managed database. Do not delete that database or its data.
- The Database rule in the Lovable-managed block above is obsolete for this project and is superseded by these repository-owned project rules. Do not route schema changes to the former Lovable database.
- All persistence goes through `src/services/storage` (interfaces in `types.ts`, wiring in `index.ts`); components use `src/hooks/use-data.ts`, never localStorage directly. Why: swapping a store for a database must touch one file.
- Keep the database architecture normalized, maintainable, and secure, with appropriate types, relationships, constraints, indexes, financial precision, timestamps, and status validation. Preserve separation between database access, business logic, validation, and error handling; reuse existing functionality rather than duplicating it.
- Keep Row Level Security enabled and use least-privilege policies. Tax Invoice database operations require Supabase Auth; the existing app login is not Supabase authentication. Frontend code may use only the public anon/publishable key and must never expose a service-role credential.
- Manage schema through version-controlled SQL migrations in this repository only after the owner has explicitly approved the migration workflow and specific schema changes. Do not create, modify, commit, or execute unapproved migrations; migration execution always requires explicit owner approval.
- Preserve the existing UI, login behavior, document templates, PDF generation, OCR, and local functionality when changing the database architecture.
- Keep concerns separate: templates in `src/components/documents/templates`, PDF in `src/services/pdf`, OCR/parsing in `src/services/extraction`, maths in `src/services/calc.ts`. Why: owner's requirement.
- Printed-document styles live in `src/styles/document.css` with fixed hex colours, not theme tokens. Why: print output must not change with the app theme.
- Brand images are plain files in `public/brand`, not CDN asset pointers. Why: the app must run without Lovable services.
