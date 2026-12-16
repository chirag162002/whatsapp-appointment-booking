-- Clinic setup, schedules and the booking engine.

create extension if not exists btree_gist with schema extensions;

create type public.schedule_mode as enum ('slot', 'token');
create type public.time_off_reason as enum ('leave', 'holiday');
create type public.appointment_status as enum (
  'held', 'booked', 'checked_in', 'with_doctor', 'completed',
  'cancelled', 'no_show', 'expired', 'rescheduled'
);
create type public.appointment_source as enum ('whatsapp', 'walk_in', 'phone');

alter table public.clinics
  add column hold_minutes int not null default 5 check (hold_minutes between 1 and 60);

-- null means every branch; only used for receptionists.
alter table public.memberships add column branch_ids uuid[];

-- Setup ---------------------------------------------------------------------

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  name text not null check (length(trim(name)) between 2 and 80),
  address text not null default '',
  map_url text not null default '' check (map_url = '' or map_url like 'https://%'),
  phone text not null default '',
  active boolean not null default true,
  unique (id, clinic_id),
  unique (clinic_id, name)
);

create table public.doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  user_id uuid,
  display_name text not null check (length(trim(display_name)) between 2 and 80),
  speciality text not null default '',
  active boolean not null default true,
  unique (id, clinic_id),
  unique (clinic_id, user_id),
  -- A linked login must be a member of the same clinic.
  foreign key (clinic_id, user_id) references public.memberships (clinic_id, user_id)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  name_en text not null check (length(trim(name_en)) between 2 and 80),
  name_hi text not null default '',
  fee_paise int not null default 0 check (fee_paise >= 0),
  active boolean not null default true,
  unique (id, clinic_id),
  unique (clinic_id, name_en)
);

create table public.doctor_branches (
  clinic_id uuid not null,
  doctor_id uuid not null,
  branch_id uuid not null,
  primary key (doctor_id, branch_id),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (branch_id, clinic_id) references public.branches (id, clinic_id)
);

create table public.doctor_services (
  clinic_id uuid not null,
  doctor_id uuid not null,
  service_id uuid not null,
  fee_paise int check (fee_paise >= 0),
  primary key (doctor_id, service_id),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (service_id, clinic_id) references public.services (id, clinic_id)
);

-- One row is one sitting. A break is the gap between two rows.
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  doctor_id uuid not null,
  branch_id uuid not null,
  weekday int not null check (weekday between 0 and 6), -- 0 is Sunday
  start_time time not null,
  end_time time not null,
  mode public.schedule_mode not null default 'slot',
  slot_min int check (slot_min between 5 and 240),
  buffer_min int not null default 0 check (buffer_min between 0 and 60),
  capacity int not null default 1 check (capacity between 1 and 20),
  max_tokens int check (max_tokens between 1 and 500),
  check (end_time > start_time),
  check ((mode = 'slot' and slot_min is not null) or (mode = 'token' and max_tokens is not null)),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (branch_id, clinic_id) references public.branches (id, clinic_id),
  -- A doctor cannot sit in two places at once.
  constraint schedules_no_overlap exclude using gist (
    doctor_id with =,
    weekday with =,
    int4range(extract(epoch from start_time)::int, extract(epoch from end_time)::int) with &&
  )
);

-- doctor_id null: a holiday. branch_id null: every branch.
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  doctor_id uuid,
  branch_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason public.time_off_reason not null,
  note text not null default '',
  check (ends_at > starts_at),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (branch_id, clinic_id) references public.branches (id, clinic_id)
);

-- Patients (screens arrive in Phase 3) --------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  wa_user_id text,
  phone text,
  language text not null default 'en' check (language in ('en', 'hi')),
  opted_out_at timestamptz,
  created_at timestamptz not null default now(),
  check (wa_user_id is not null or phone is not null),
  unique (id, clinic_id)
);
create unique index contacts_wa_idx on public.contacts (clinic_id, wa_user_id) where wa_user_id is not null;
create unique index contacts_phone_idx on public.contacts (clinic_id, phone) where phone is not null;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  contact_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  birth_year int,
  is_minor boolean not null default false,
  relation text not null default 'self',
  created_at timestamptz not null default now(),
  unique (id, clinic_id),
  foreign key (contact_id, clinic_id) references public.contacts (id, clinic_id)
);
create index patients_contact_idx on public.patients (contact_id);

-- Appointments --------------------------------------------------------------

create table public.queue_sessions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  doctor_id uuid not null,
  branch_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  max_tokens int not null,
  last_token int not null default 0,
  delay_min int not null default 0,
  unique (id, clinic_id),
  unique (doctor_id, starts_at),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (branch_id, clinic_id) references public.branches (id, clinic_id)
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  branch_id uuid not null,
  doctor_id uuid not null,
  service_id uuid not null,
  patient_id uuid not null,
  mode public.schedule_mode not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  block_end_at timestamptz not null,
  seat int,
  queue_session_id uuid,
  token_no int,
  status public.appointment_status not null,
  source public.appointment_source not null,
  hold_expires_at timestamptz,
  fee_paise int not null,
  delay_min int not null default 0,
  rescheduled_from uuid references public.appointments (id),
  created_at timestamptz not null default now(),
  unique (id, clinic_id),
  unique (queue_session_id, token_no),
  check (block_end_at >= end_at and end_at > start_at),
  check ((mode = 'slot' and seat is not null) or (mode = 'token' and token_no is not null and queue_session_id is not null)),
  check ((status = 'held') = (hold_expires_at is not null)),
  foreign key (branch_id, clinic_id) references public.branches (id, clinic_id),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id),
  foreign key (service_id, clinic_id) references public.services (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (queue_session_id, clinic_id) references public.queue_sessions (id, clinic_id),
  -- The guarantee against double booking. Nothing in the app can get round it.
  constraint no_double_booking exclude using gist (
    doctor_id with =,
    seat with =,
    tstzrange(start_at, block_end_at) with &&
  ) where (mode = 'slot' and status in ('held', 'booked', 'checked_in', 'with_doctor', 'completed'))
);
create index appointments_calendar_idx on public.appointments (clinic_id, branch_id, start_at);
create index appointments_doctor_idx on public.appointments (doctor_id, start_at);
create index appointments_patient_idx on public.appointments (patient_id, start_at desc);
create index appointments_hold_idx on public.appointments (hold_expires_at) where status = 'held';

create table public.appointment_events (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  appointment_id uuid not null,
  from_status public.appointment_status,
  to_status public.appointment_status not null,
  actor_id uuid,
  at timestamptz not null default now(),
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id)
);
create index appointment_events_idx on public.appointment_events (appointment_id);

create function app.check_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> old.status and not (
       (old.status = 'held' and new.status in ('booked', 'expired', 'cancelled'))
    or (old.status = 'booked' and new.status in ('checked_in', 'cancelled', 'rescheduled', 'no_show'))
    or (old.status = 'checked_in' and new.status in ('with_doctor', 'cancelled', 'no_show'))
    or (old.status = 'with_doctor' and new.status = 'completed')
    or (old.status = 'no_show' and new.status = 'checked_in')
  ) then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  return new;
end $$;

create trigger appointments_status_rules
  before update of status on public.appointments
  for each row execute function app.check_status_change();

create function app.log_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.appointment_events (clinic_id, appointment_id, to_status, actor_id)
    values (new.clinic_id, new.id, new.status, auth.uid());
  elsif new.status <> old.status then
    insert into public.appointment_events (clinic_id, appointment_id, from_status, to_status, actor_id)
    values (new.clinic_id, new.id, old.status, new.status, auth.uid());
  end if;
  return null;
end $$;

create trigger appointments_log
  after insert or update of status on public.appointments
  for each row execute function app.log_status();

-- Audit every setup change ---------------------------------------------------

create function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  perform app.audit(auth.uid(), (v_row ->> 'clinic_id')::uuid,
    tg_table_name || '.' || lower(tg_op), tg_table_name, v_row ->> 'id', v_row);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['branches', 'doctors', 'services', 'doctor_branches',
                           'doctor_services', 'schedules', 'time_off'] loop
    execute format(
      'create trigger %I_audit after insert or update or delete on public.%I
       for each row execute function app.audit_row()', t, t);
  end loop;
end $$;

-- Permissions ---------------------------------------------------------------

create function app.can_manage(p_clinic uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_member(p_clinic, array['owner']::public.member_role[])
    and exists (select 1 from public.clinics where id = p_clinic and status = 'active')
$$;

/** Owner, or a receptionist allowed at this branch. */
create function app.works_desk(p_clinic uuid, p_branch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships
    where clinic_id = p_clinic and user_id = auth.uid() and active
      and (role = 'owner'
        or (role = 'receptionist' and (branch_ids is null or p_branch = any (branch_ids))))
  )
$$;

create function app.is_own_doctor(p_doctor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.doctors d
    where d.id = p_doctor and d.user_id = auth.uid()
      and app.is_member(d.clinic_id, array['doctor']::public.member_role[])
  )
$$;

do $$
declare t text;
begin
  foreach t in array array['branches', 'doctors', 'services', 'doctor_branches',
                           'doctor_services', 'schedules', 'time_off'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (app.is_member(clinic_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated
      with check (app.can_manage(clinic_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
      using (app.can_manage(clinic_id)) with check (app.can_manage(clinic_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated
      using (app.can_manage(clinic_id))', t || '_delete', t);
  end loop;
end $$;

alter table public.contacts enable row level security;
alter table public.patients enable row level security;
alter table public.queue_sessions enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_events enable row level security;

create policy appointments_read on public.appointments for select to authenticated
  using (app.works_desk(clinic_id, branch_id) or app.is_own_doctor(doctor_id));

create policy queue_sessions_read on public.queue_sessions for select to authenticated
  using (app.works_desk(clinic_id, branch_id) or app.is_own_doctor(doctor_id));

-- Visible to whoever can see the appointment.
create policy appointment_events_read on public.appointment_events for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id));

create policy patients_read on public.patients for select to authenticated
  using (
    app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[])
    or exists (select 1 from public.appointments a where a.patient_id = patients.id)
  );

create policy contacts_read on public.contacts for select to authenticated
  using (
    app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[])
    or exists (select 1 from public.patients p where p.contact_id = contacts.id)
  );

revoke all on public.branches, public.doctors, public.services, public.doctor_branches,
  public.doctor_services, public.schedules, public.time_off, public.contacts, public.patients,
  public.queue_sessions, public.appointments, public.appointment_events
  from anon, authenticated, service_role;

grant select, insert, update on public.branches, public.doctors, public.services to authenticated;
grant select, insert, update, delete on public.doctor_branches, public.doctor_services,
  public.schedules, public.time_off to authenticated;
grant select on public.contacts, public.patients, public.queue_sessions,
  public.appointments, public.appointment_events to authenticated;
grant select on public.branches, public.doctors, public.services, public.doctor_branches,
  public.doctor_services, public.schedules, public.time_off, public.queue_sessions,
  public.appointments, public.appointment_events to service_role;
grant select, insert on public.contacts, public.patients to service_role;

create function public.set_member_branches(p_membership uuid, p_branches uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.memberships where id = p_membership;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_can_manage_staff(auth.uid(), v_clinic);
  if exists (
    select 1 from unnest(p_branches) b
    where not exists (select 1 from public.branches where id = b and clinic_id = v_clinic)
  ) then raise exception 'NOT_FOUND'; end if;
  update public.memberships
  set branch_ids = nullif(p_branches, '{}'), updated_at = now() where id = p_membership;
  perform app.audit(auth.uid(), v_clinic, 'staff.branches', 'membership', p_membership::text,
    jsonb_build_object('branch_ids', p_branches));
end $$;

-- Slot engine ---------------------------------------------------------------
-- One definition of "which times exist", used to show and to accept bookings.

create function app.sittings(p_doctor uuid, p_branch uuid, p_date date)
returns table (
  mode public.schedule_mode, start_at timestamptz, end_at timestamptz,
  block_end_at timestamptz, capacity int, max_tokens int
)
language sql stable security definer set search_path = '' as $$
  with open as (
    select s.*, c.timezone
    from public.schedules s
    join public.doctors d on d.id = s.doctor_id and d.active
    join public.branches b on b.id = s.branch_id and b.active
    join public.doctor_branches db on db.doctor_id = s.doctor_id and db.branch_id = s.branch_id
    join public.clinics c on c.id = s.clinic_id
    where s.doctor_id = p_doctor and s.branch_id = p_branch
      and s.weekday = extract(dow from p_date)::int
  ),
  times as (
    -- Slot mode: every slot that ends inside the sitting.
    select o.mode, o.clinic_id,
      (p_date + o.start_time + g.n * make_interval(mins => o.slot_min + o.buffer_min))
        at time zone o.timezone as start_at,
      make_interval(mins => o.slot_min) as length,
      make_interval(mins => o.buffer_min) as buffer,
      o.capacity, null::int as max_tokens
    from open o
    cross join lateral generate_series(0,
      ((extract(epoch from (o.end_time - o.start_time))::int / 60) - o.slot_min)
        / (o.slot_min + o.buffer_min)) as g(n)
    where o.mode = 'slot'
      and extract(epoch from (o.end_time - o.start_time)) / 60 >= o.slot_min
    union all
    -- Token mode: the whole sitting is one queue.
    select o.mode, o.clinic_id, (p_date + o.start_time) at time zone o.timezone,
      o.end_time - o.start_time, interval '0', 1, o.max_tokens
    from open o
    where o.mode = 'token'
  )
  select t.mode, t.start_at, t.start_at + t.length, t.start_at + t.length + t.buffer,
    t.capacity, t.max_tokens
  from times t
  where not exists (
    select 1 from public.time_off x
    where x.clinic_id = t.clinic_id
      and (x.doctor_id is null or x.doctor_id = p_doctor)
      and (x.branch_id is null or x.branch_id = p_branch)
      -- Leave during part of a token sitting does not close the whole queue.
      and case when t.mode = 'slot'
        then tstzrange(x.starts_at, x.ends_at) && tstzrange(t.start_at, t.start_at + t.length)
        else tstzrange(x.starts_at, x.ends_at) @> tstzrange(t.start_at, t.start_at + t.length)
      end
  )
$$;

/** Places still free: seats in slot mode, tokens in token mode. */
create function public.available_slots(p_doctor uuid, p_branch uuid, p_date date)
returns table (
  mode public.schedule_mode, start_at timestamptz, end_at timestamptz, free int
)
language plpgsql stable security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.doctors where id = p_doctor;
  if coalesce(auth.role(), '') <> 'service_role' and not app.is_member(v_clinic) then
    raise exception 'FORBIDDEN';
  end if;

  return query
  select s.mode, s.start_at, s.end_at,
    case when s.mode = 'slot' then (
      select count(*)::int from generate_series(1, s.capacity) as seats(n)
      where not exists (
        select 1 from public.appointments a
        where a.doctor_id = p_doctor and a.mode = 'slot' and a.seat = seats.n
          and a.status in ('held', 'booked', 'checked_in', 'with_doctor', 'completed')
          and (a.status <> 'held' or a.hold_expires_at > now())
          and tstzrange(a.start_at, a.block_end_at) && tstzrange(s.start_at, s.block_end_at)
      )
    ) else greatest(0, s.max_tokens - (
      select count(*)::int from public.appointments a
      join public.queue_sessions q on q.id = a.queue_session_id
      where q.doctor_id = p_doctor and q.starts_at = s.start_at
        and a.status not in ('cancelled', 'expired', 'rescheduled')
        and (a.status <> 'held' or a.hold_expires_at > now())
    )) end
  from app.sittings(p_doctor, p_branch, p_date) s
  order by s.start_at;
end $$;

/**
 * Holds (p_hold) or books a place. Callers: desk staff, or the server for
 * WhatsApp. p_start is a slot start, or a token sitting's start.
 */
create function public.create_booking(
  p_doctor uuid, p_branch uuid, p_service uuid, p_patient uuid,
  p_start timestamptz, p_source public.appointment_source, p_hold boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_clinic public.clinics;
  v_sitting record;
  v_fee int;
  v_seat int;
  v_session public.queue_sessions;
  v_token int;
  v_id uuid;
  v_status public.appointment_status := case when p_hold then 'held' else 'booked' end;
  v_expires timestamptz;
begin
  select c.* into v_clinic from public.clinics c
  join public.doctors d on d.clinic_id = c.id where d.id = p_doctor;
  if not found then raise exception 'FORBIDDEN'; end if;
  if coalesce(auth.role(), '') <> 'service_role' and not app.works_desk(v_clinic.id, p_branch) then
    raise exception 'FORBIDDEN';
  end if;
  if v_clinic.status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;

  select * into v_sitting from app.sittings(p_doctor, p_branch, (p_start at time zone v_clinic.timezone)::date) s
  where s.start_at = p_start;
  if not found or v_sitting.end_at <= now() then raise exception 'NOT_A_SLOT'; end if;

  select coalesce(ds.fee_paise, s.fee_paise) into v_fee
  from public.doctor_services ds join public.services s on s.id = ds.service_id and s.active
  where ds.doctor_id = p_doctor and ds.service_id = p_service;
  if not found then raise exception 'NOT_OFFERED'; end if;

  if p_hold then v_expires := now() + make_interval(mins => v_clinic.hold_minutes); end if;

  -- One booking at a time per doctor, so racers queue instead of deadlocking.
  perform pg_advisory_xact_lock(hashtextextended(p_doctor::text, 0));

  -- The constraint cannot read the clock, so free lapsed holds first.
  update public.appointments set status = 'expired', hold_expires_at = null
  where doctor_id = p_doctor and status = 'held' and hold_expires_at <= now();

  if v_sitting.mode = 'slot' then
    select n into v_seat from generate_series(1, v_sitting.capacity) as seats(n)
    where not exists (
      select 1 from public.appointments a
      where a.doctor_id = p_doctor and a.mode = 'slot' and a.seat = seats.n
        and a.status in ('held', 'booked', 'checked_in', 'with_doctor', 'completed')
        and tstzrange(a.start_at, a.block_end_at) && tstzrange(v_sitting.start_at, v_sitting.block_end_at)
    )
    order by n limit 1;
    if v_seat is null then raise exception 'SLOT_TAKEN'; end if;
  else
    insert into public.queue_sessions (clinic_id, doctor_id, branch_id, starts_at, ends_at, max_tokens)
    values (v_clinic.id, p_doctor, p_branch, v_sitting.start_at, v_sitting.end_at, v_sitting.max_tokens)
    on conflict (doctor_id, starts_at) do update
      set ends_at = excluded.ends_at, max_tokens = excluded.max_tokens
    returning * into v_session;
    if (select count(*) from public.appointments
        where queue_session_id = v_session.id
          and status not in ('cancelled', 'expired', 'rescheduled')) >= v_session.max_tokens
    then raise exception 'SESSION_FULL'; end if;
    update public.queue_sessions set last_token = last_token + 1
    where id = v_session.id returning last_token into v_token;
  end if;

  insert into public.appointments (
    clinic_id, branch_id, doctor_id, service_id, patient_id, mode, start_at, end_at, block_end_at,
    seat, queue_session_id, token_no, status, source, hold_expires_at, fee_paise
  ) values (
    v_clinic.id, p_branch, p_doctor, p_service, p_patient, v_sitting.mode, v_sitting.start_at,
    v_sitting.end_at, v_sitting.block_end_at, v_seat, v_session.id, v_token, v_status, p_source,
    v_expires, v_fee
  ) returning id into v_id;
  return v_id;
end $$;

create function public.confirm_appointment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.appointments;
begin
  select * into v from public.appointments where id = p_id for update;
  if not found or (coalesce(auth.role(), '') <> 'service_role'
                   and not app.works_desk(v.clinic_id, v.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if v.status <> 'held' or v.hold_expires_at <= now() then raise exception 'HOLD_EXPIRED'; end if;
  update public.appointments set status = 'booked', hold_expires_at = null where id = p_id;
end $$;

revoke all on function
  public.set_member_branches(uuid, uuid[]),
  public.available_slots(uuid, uuid, date),
  public.create_booking(uuid, uuid, uuid, uuid, timestamptz, public.appointment_source, boolean),
  public.confirm_appointment(uuid)
  from public, anon, authenticated, service_role;
revoke all on function app.sittings(uuid, uuid, date), app.audit_row(), app.log_status(),
  app.can_manage(uuid), app.works_desk(uuid, uuid), app.is_own_doctor(uuid) from public;

grant execute on function public.set_member_branches(uuid, uuid[]) to authenticated;
grant execute on function
  public.available_slots(uuid, uuid, date),
  public.create_booking(uuid, uuid, uuid, uuid, timestamptz, public.appointment_source, boolean),
  public.confirm_appointment(uuid)
  to authenticated, service_role;
grant execute on function app.can_manage(uuid), app.works_desk(uuid, uuid), app.is_own_doctor(uuid)
  to authenticated;
