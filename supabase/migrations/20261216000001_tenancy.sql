-- Clinics, staff and audit log. All writes go through the functions below,
-- so permission checks and audit entries cannot be skipped.

create schema app;

create type public.clinic_status as enum ('active', 'suspended');
create type public.member_role as enum ('owner', 'receptionist', 'doctor');

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.clinic_status not null default 'active',
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  created_at timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

create table public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  can_refund boolean not null default false,
  can_export boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, user_id),
  unique (id, clinic_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  clinic_id uuid references public.clinics (id),
  -- No foreign key: the history must survive if a user is removed.
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  at timestamptz not null default now()
);
create index audit_log_clinic_idx on public.audit_log (clinic_id, at desc);

-- Triggers ------------------------------------------------------------------

create function app.block_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log is append only';
end $$;

create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function app.block_change();

create function app.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

create trigger auth_user_profile
  after insert or update of email on auth.users
  for each row execute function app.sync_profile();

-- Permission helpers --------------------------------------------------------

create function app.is_platform_admin(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = p_user)
$$;

create function app.is_member(
  p_clinic uuid,
  p_roles public.member_role[] default null,
  p_user uuid default auth.uid()
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where clinic_id = p_clinic and user_id = p_user and active
      and (p_roles is null or role = any (p_roles))
  )
$$;

create function app.audit(
  p_actor uuid, p_clinic uuid, p_action text, p_entity text, p_entity_id text, p_diff jsonb default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, clinic_id, action, entity, entity_id, diff)
  values (p_actor, p_clinic, p_action, p_entity, p_entity_id, p_diff)
$$;

-- Row-level security --------------------------------------------------------

alter table public.clinics enable row level security;
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.memberships enable row level security;
alter table public.audit_log enable row level security;

create policy clinics_read on public.clinics for select to authenticated
  using (app.is_member(id) or app.is_platform_admin());

create policy profiles_read on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or app.is_platform_admin()
    or exists (
      select 1 from public.memberships m
      where m.user_id = profiles.id
        and app.is_member(m.clinic_id, array['owner']::public.member_role[])
    )
  );

create policy platform_admins_read on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy memberships_read on public.memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or app.is_member(clinic_id, array['owner']::public.member_role[])
    or app.is_platform_admin()
  );

-- Platform admins see only clinic-level events, never a clinic's own activity.
create policy audit_read on public.audit_log for select to authenticated
  using (
    app.is_member(clinic_id, array['owner']::public.member_role[])
    or (app.is_platform_admin() and action like 'clinic.%')
  );

-- Staff actions -------------------------------------------------------------

create function public.create_clinic(p_name text, p_slug text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.is_platform_admin() then raise exception 'FORBIDDEN'; end if;
  insert into public.clinics (name, slug) values (trim(p_name), p_slug) returning id into v_id;
  perform app.audit(auth.uid(), v_id, 'clinic.create', 'clinic', v_id::text);
  return v_id;
end $$;

create function public.set_clinic_status(p_clinic uuid, p_status public.clinic_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then raise exception 'FORBIDDEN'; end if;
  update public.clinics set status = p_status, updated_at = now() where id = p_clinic;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform app.audit(auth.uid(), p_clinic, 'clinic.status', 'clinic', p_clinic::text,
    jsonb_build_object('status', p_status));
end $$;

-- Owners act on an active clinic; platform admins may also act on a suspended one.
create function app.assert_can_manage_staff(p_actor uuid, p_clinic uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status public.clinic_status;
begin
  -- Locks the clinic so two changes cannot both remove the last owner.
  select status into v_status from public.clinics where id = p_clinic for update;
  if app.is_platform_admin(p_actor) then return; end if;
  if not app.is_member(p_clinic, array['owner']::public.member_role[], p_actor) then
    raise exception 'FORBIDDEN';
  end if;
  if v_status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;
end $$;

create function public.update_membership(
  p_membership uuid, p_role public.member_role, p_can_refund boolean,
  p_can_export boolean, p_active boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.memberships;
begin
  select * into v_old from public.memberships where id = p_membership;
  -- Same answer for "missing" and "someone else's clinic".
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_can_manage_staff(auth.uid(), v_old.clinic_id);

  if v_old.role = 'owner' and v_old.active and (p_role <> 'owner' or not p_active)
     and not exists (
       select 1 from public.memberships
       where clinic_id = v_old.clinic_id and role = 'owner' and active and id <> v_old.id
     )
  then raise exception 'LAST_OWNER'; end if;

  update public.memberships
  set role = p_role, can_refund = p_can_refund, can_export = p_can_export,
      active = p_active, updated_at = now()
  where id = p_membership;

  perform app.audit(auth.uid(), v_old.clinic_id, 'staff.update', 'membership', p_membership::text,
    jsonb_build_object('role', p_role, 'can_refund', p_can_refund,
                       'can_export', p_can_export, 'active', p_active));
end $$;

-- Server only: the app creates the auth user first, then calls this.
create function public.add_membership(
  p_actor uuid, p_clinic uuid, p_user uuid, p_role public.member_role
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.assert_can_manage_staff(p_actor, p_clinic);
  if exists (select 1 from public.memberships where clinic_id = p_clinic and user_id = p_user) then
    raise exception 'ALREADY_MEMBER';
  end if;
  -- Whoever holds a pending invite link could claim the account, so do not
  -- attach a never-used account that another clinic invited.
  if exists (select 1 from public.memberships where user_id = p_user)
     and (select last_sign_in_at from auth.users where id = p_user) is null
  then raise exception 'PENDING_ELSEWHERE'; end if;

  insert into public.memberships (clinic_id, user_id, role)
  values (p_clinic, p_user, p_role) returning id into v_id;
  perform app.audit(p_actor, p_clinic, 'staff.add', 'membership', v_id::text,
    jsonb_build_object('role', p_role));
  return v_id;
end $$;

-- Server only: may this actor get a set-password link for this user?
-- A link gives control of the account, so it is refused for anyone who also
-- belongs to another clinic or is a platform admin.
create function public.authorize_password_link(p_actor uuid, p_clinic uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_can_manage_staff(p_actor, p_clinic);
  if app.is_platform_admin(p_user)
     or not exists (select 1 from public.memberships where clinic_id = p_clinic and user_id = p_user and active)
     or exists (select 1 from public.memberships where clinic_id <> p_clinic and user_id = p_user)
  then return false; end if;
  perform app.audit(p_actor, p_clinic, 'staff.password_link', 'user', p_user::text);
  return true;
end $$;

create function public.log_admin_sign_in() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.is_platform_admin() then
    perform app.audit(auth.uid(), null, 'auth.admin_sign_in', 'user', auth.uid()::text);
  end if;
  insert into public.audit_log (actor_id, clinic_id, action, entity, entity_id)
  select auth.uid(), clinic_id, 'auth.owner_sign_in', 'user', auth.uid()::text
  from public.memberships where user_id = auth.uid() and role = 'owner' and active;
end $$;

-- Grants --------------------------------------------------------------------
-- Start from nothing, whatever the project's default privileges are.

revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated, service_role;
revoke all on all functions in schema app from public;

grant select on public.clinics, public.profiles, public.platform_admins,
  public.memberships, public.audit_log to authenticated;
grant select on public.clinics, public.profiles, public.memberships, public.audit_log to service_role;
grant select, insert on public.platform_admins to service_role;

grant usage on schema app to authenticated;
grant execute on function app.is_platform_admin(uuid), app.is_member(uuid, public.member_role[], uuid)
  to authenticated;

grant execute on function
  public.create_clinic(text, text),
  public.set_clinic_status(uuid, public.clinic_status),
  public.update_membership(uuid, public.member_role, boolean, boolean, boolean),
  public.log_admin_sign_in()
  to authenticated;
grant execute on function
  public.add_membership(uuid, uuid, uuid, public.member_role),
  public.authorize_password_link(uuid, uuid, uuid)
  to service_role;
