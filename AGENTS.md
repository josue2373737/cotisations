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
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Use TanStack Start file routes and a shared CotiShell around the root Outlet to keep navigation consistent.
- Without `VITE_SUPABASE_URL`, the app runs in demonstration mode: example data and simulated actions must be explicitly marked as demonstrations, with no browser persistence or real financial writes.
- With Supabase configured, the app requires a sign-in (identifiant → `identifiant@<COTI_DOMAINE_COMPTES>`) and takes roles from the `mes_droits()` RPC. Screens not yet wired to the database must keep showing that their figures are demonstrations.
- The database is the owner's own Supabase project, not Lovable Cloud. Its schema lives in `sql/` (numbered files, run by hand in the Supabase SQL editor; never edit an applied file, add a new one) with tests in `sql/tests/`. Financial writes go only through the SQL functions of `sql/0003-fonctions.sql`; `operations` and `journal` are append-only.
