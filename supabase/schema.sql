-- Maison Noire: execute once in the Supabase SQL Editor.
-- Reservations are shared with workspace members; profile and app data stay private.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  data_type text not null check (length(data_type) between 1 and 100),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  max_members smallint not null default 5 check (max_members between 1 and 5),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create or replace function public.enforce_workspace_member_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_limit smallint;
begin
  select workspace.max_members into member_limit
  from public.workspaces as workspace
  where workspace.id = new.workspace_id
  for update;
  if member_limit is null then
    raise exception 'Workspace does not exist';
  end if;
  if not exists (
    select 1 from public.workspace_members as membership
    where membership.workspace_id = new.workspace_id
      and membership.user_id = new.user_id
  ) and (
    select count(*) from public.workspace_members as membership
    where membership.workspace_id = new.workspace_id
  ) >= member_limit then
    raise exception 'Workspace member limit reached';
  end if;
  return new;
end;
$$;

drop trigger if exists workspace_members_enforce_limit on public.workspace_members;
create trigger workspace_members_enforce_limit
before insert or update on public.workspace_members
for each row execute function public.enforce_workspace_member_limit();

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  service_date date not null check (extract(isodow from service_date) in (5, 6)),
  table_id text not null check (table_id in (
    'T01', 'T02', 'T03', 'T04', 'T05', 'T06',
    'T07', 'T08', 'T09', 'T10', 'T11', 'T12'
  )),
  rp text not null check (length(trim(rp)) between 1 and 70),
  client text not null check (length(trim(client)) between 1 and 70),
  instagram text not null default '' check (length(instagram) <= 40),
  guests smallint not null check (
    guests >= 1 and guests <= case table_id
      when 'T01' then 8 when 'T02' then 6 when 'T03' then 8 when 'T04' then 10
      when 'T05' then 6 when 'T06' then 8 when 'T07' then 8 when 'T08' then 6
      when 'T09' then 6 when 'T10' then 8 when 'T11' then 8 when 'T12' then 10
    end
  ),
  budget numeric(12, 2) not null check (budget >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, service_date, table_id)
);

create index if not exists app_data_user_type_updated_idx
  on public.app_data (user_id, data_type, updated_at desc);
create index if not exists workspace_members_user_idx
  on public.workspace_members (user_id, workspace_id);
create index if not exists reservations_workspace_date_idx
  on public.reservations (workspace_id, service_date);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at before update on public.user_settings
for each row execute function public.set_updated_at();
drop trigger if exists app_data_set_updated_at on public.app_data;
create trigger app_data_set_updated_at before update on public.app_data
for each row execute function public.set_updated_at();
drop trigger if exists reservations_set_updated_at on public.reservations;
create trigger reservations_set_updated_at before update on public.reservations
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members as membership
    where membership.workspace_id = target_workspace
      and target_workspace = '00000000-0000-4000-8000-000000000001'::uuid
      and membership.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.enforce_workspace_member_limit() from public, anon, authenticated;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.app_data enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.reservations enable row level security;

drop policy if exists "profiles_read_own" on public.profiles;
create policy "profiles_read_own" on public.profiles
for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "settings_read_own" on public.user_settings;
create policy "settings_read_own" on public.user_settings
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "settings_insert_own" on public.user_settings;
create policy "settings_insert_own" on public.user_settings
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "settings_update_own" on public.user_settings;
create policy "settings_update_own" on public.user_settings
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
drop policy if exists "settings_delete_own" on public.user_settings;
create policy "settings_delete_own" on public.user_settings
for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "app_data_read_own" on public.app_data;
create policy "app_data_read_own" on public.app_data
for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "app_data_insert_own" on public.app_data;
create policy "app_data_insert_own" on public.app_data
for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "app_data_update_own" on public.app_data;
create policy "app_data_update_own" on public.app_data
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
drop policy if exists "app_data_delete_own" on public.app_data;
create policy "app_data_delete_own" on public.app_data
for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
for select to authenticated
using (public.is_workspace_member(id));
drop policy if exists "members_read_workspace" on public.workspace_members;
create policy "members_read_workspace" on public.workspace_members
for select to authenticated
using (user_id = (select auth.uid()) or public.is_workspace_member(workspace_id));

drop policy if exists "reservations_read_workspace" on public.reservations;
create policy "reservations_read_workspace" on public.reservations
for select to authenticated
using (public.is_workspace_member(workspace_id));
drop policy if exists "reservations_insert_workspace" on public.reservations;
create policy "reservations_insert_workspace" on public.reservations
for insert to authenticated
with check (
  public.is_workspace_member(workspace_id)
  and created_by = (select auth.uid())
);
drop policy if exists "reservations_update_workspace" on public.reservations;
create policy "reservations_update_workspace" on public.reservations
for update to authenticated
using (public.is_workspace_member(workspace_id))
with check (public.is_workspace_member(workspace_id));
drop policy if exists "reservations_delete_workspace" on public.reservations;
create policy "reservations_delete_workspace" on public.reservations
for delete to authenticated
using (public.is_workspace_member(workspace_id));

grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_settings, public.app_data to authenticated;
grant select on public.workspaces, public.workspace_members to authenticated;
grant select, delete on public.reservations to authenticated;
grant insert (workspace_id, created_by, service_date, table_id, rp, client, instagram, guests, budget)
  on public.reservations to authenticated;
grant update (service_date, table_id, rp, client, instagram, guests, budget)
  on public.reservations to authenticated;
revoke all on public.profiles, public.user_settings, public.app_data,
  public.workspaces, public.workspace_members, public.reservations from anon;

insert into public.workspaces (id, name, max_members)
values ('00000000-0000-4000-8000-000000000001', 'Maison Noire', 5)
on conflict (id) do nothing;

-- After creating users in Authentication > Users, add their UUIDs below:
-- select id, email from auth.users;
-- insert into public.workspace_members (workspace_id, user_id, role) values
--   ('00000000-0000-4000-8000-000000000001', '<AUTH_USER_UUID>', 'admin'),
--   ('00000000-0000-4000-8000-000000000001', '<AUTH_USER_UUID>', 'member');
