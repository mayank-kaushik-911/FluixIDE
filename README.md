# FluixIDE

## Cloud sync setup

GitHub Pages deployment generates `cloud-config.js` from repository secrets. Add
these values under **Settings > Secrets and variables > Actions**:

- Secret `SUPABASE_URL`
- Secret `SUPABASE_ANON_KEY`
- Variable `AI_PROXY_URL` (optional)

The Supabase anon key is a publishable browser client key and is protected by row-level
security; it is never committed to the repository. Do not add a Supabase service-role
key or any private API token to GitHub Actions variables.

Apply the migration in `supabase/migrations/` to the Supabase project. The migration
creates the `workspaces` table and its row-level security policies.