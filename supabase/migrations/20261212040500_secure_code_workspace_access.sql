drop policy if exists "Users can read their own workspaces" on public.workspaces;
drop policy if exists "Users can insert their own workspaces" on public.workspaces;
drop policy if exists "Users can update their own workspaces" on public.workspaces;

create extension if not exists pgcrypto with schema extensions;

alter table public.workspaces
  add column if not exists access_hash bytea;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'workspaces'
      and column_name = 'sync_code'
  ) then
    update public.workspaces
    set access_hash = extensions.digest(sync_code, 'sha256')
    where access_hash is null
      and sync_code is not null;
  end if;
end;
$$;

alter table public.workspaces
  alter column access_hash set not null;

alter table public.workspaces
  drop constraint if exists workspaces_pkey;

alter table public.workspaces
  add constraint workspaces_pkey primary key (access_hash);

drop index if exists public.workspaces_user_id_updated_at_idx;

alter table public.workspaces
  drop column if exists sync_code;

alter table public.workspaces
  drop column if exists user_id;

alter table public.workspaces
  drop column if exists github_username;

alter table public.workspaces enable row level security;

drop policy if exists "Anyone can read workspaces" on public.workspaces;
drop policy if exists "Users can read their own workspaces" on public.workspaces;
drop policy if exists "Users can insert their own workspaces" on public.workspaces;
drop policy if exists "Users can update owned or unowned workspaces" on public.workspaces;
drop policy if exists "Users can update their own workspaces" on public.workspaces;

revoke all on public.workspaces from public, anon, authenticated;

create or replace function public.load_workspace(p_code text)
returns table (
  files jsonb,
  committed_files jsonb,
  commits jsonb,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    workspace.files,
    workspace.committed_files,
    workspace.commits,
    workspace.updated_at
  from public.workspaces as workspace
  where p_code ~ '^FLUIX-[A-Z2-9]{24}$'
    and workspace.access_hash = extensions.digest(p_code, 'sha256');
$$;

create or replace function public.save_workspace(
  p_code text,
  p_files jsonb,
  p_committed_files jsonb,
  p_commits jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_at timestamptz;
begin
  if p_code !~ '^FLUIX-[A-Z2-9]{24}$' then
    raise exception 'Invalid sync code';
  end if;

  if p_files is null or p_committed_files is null or p_commits is null then
    raise exception 'Workspace payload is incomplete';
  end if;

  insert into public.workspaces (
    access_hash,
    files,
    committed_files,
    commits,
    updated_at
  )
  values (
    extensions.digest(p_code, 'sha256'),
    p_files,
    p_committed_files,
    p_commits,
    now()
  )
  on conflict (access_hash) do update
  set
    files = excluded.files,
    committed_files = excluded.committed_files,
    commits = excluded.commits,
    updated_at = excluded.updated_at
  returning public.workspaces.updated_at into saved_at;

  return saved_at;
end;
$$;

revoke all on function public.load_workspace(text) from public;
revoke all on function public.save_workspace(text, jsonb, jsonb, jsonb) from public;
grant execute on function public.load_workspace(text) to anon, authenticated;
grant execute on function public.save_workspace(text, jsonb, jsonb, jsonb) to anon, authenticated;
