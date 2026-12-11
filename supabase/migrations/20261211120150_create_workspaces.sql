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

grant select, insert, update on public.workspaces
  to anon, authenticated;

create policy "Anyone can read workspaces"
  on public.workspaces
  for select
  to anon, authenticated
  using (true);

create policy "Users can insert their own workspaces"
  on public.workspaces
  for insert
  to anon, authenticated
  with check (
    auth.uid() is null
    or user_id = auth.uid()
  );

create policy "Users can update owned or unowned workspaces"
  on public.workspaces
  for update
  to anon, authenticated
  using (
    user_id is null
    or auth.uid() = user_id
  )
  with check (
    user_id is null
    or auth.uid() = user_id
  );
