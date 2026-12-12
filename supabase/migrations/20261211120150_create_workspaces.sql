create table if not exists public.workspaces (
  sync_code text primary key,
  user_id uuid references auth.users (id) on delete set null,
  github_username text,
  files jsonb not null default '{}'::jsonb,
  committed_files jsonb not null default '{}'::jsonb,
  commits jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspaces_user_id_updated_at_idx
  on public.workspaces (user_id, updated_at desc);

alter table public.workspaces enable row level security;

revoke all on public.workspaces from anon;
grant select, insert, update on public.workspaces
  to authenticated;

drop policy if exists "Anyone can read workspaces" on public.workspaces;
drop policy if exists "Users can insert their own workspaces" on public.workspaces;
drop policy if exists "Users can update owned or unowned workspaces" on public.workspaces;

-- Security update: workspace data is accessible only to its authenticated owner.
create policy "Users can read their own workspaces"
  on public.workspaces
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can insert their own workspaces"
  on public.workspaces
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own workspaces"
  on public.workspaces
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
