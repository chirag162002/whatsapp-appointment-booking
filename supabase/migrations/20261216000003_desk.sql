-- Front desk: patients, consent, booking changes, visit status, merge, export and live queue.

create extension if not exists pg_trgm with schema extensions;

alter table public.patients add column merged_into uuid references public.patients (id);
create index patients_name_idx on public.patients using gin (name extensions.gin_trgm_ops);

-- Consent: each row is one grant or one withdrawal; the latest row wins. ------

create type public.consent_purpose as enum ('utility', 'marketing', 'guardian');

create table public.consents (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  contact_id uuid not null,
  patient_id uuid,
  purpose public.consent_purpose not null,
  granted boolean not null,
  source text not null check (source in ('desk', 'whatsapp')),
  notice_version text not null,
  -- Staff user id, or the WhatsApp message id.
  evidence text not null,
  at timestamptz not null default now(),
  foreign key (contact_id, clinic_id) references public.contacts (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
);
create index consents_contact_idx on public.consents (contact_id, purpose, id desc);
create index consents_clinic_idx on public.consents (clinic_id);

create function app.block_consent_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'consents is append only';
end $$;

create trigger consents_append_only
  before update or delete on public.consents
  for each row execute function app.block_consent_change();

alter table public.consents enable row level security;
-- Follows the patient policies: visible to whoever can see the contact.
create policy consents_read on public.consents for select to authenticated
  using (exists (select 1 from public.contacts c where c.id = contact_id));

revoke all on public.consents from anon, authenticated, service_role;
grant select on public.consents to authenticated;
grant select, insert on public.consents to service_role;

-- Patients -------------------------------------------------------------------

/** Owner or any receptionist of an active clinic (patients are clinic-wide). */
create function app.assert_desk(p_clinic uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_clinic, array['owner', 'receptionist']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if (select status from public.clinics where id = p_clinic) <> 'active' then
    raise exception 'CLINIC_SUSPENDED';
  end if;
end $$;

create function app.add_consent(
  p_clinic uuid, p_contact uuid, p_patient uuid, p_purpose public.consent_purpose, p_granted boolean
) returns void
language sql security definer set search_path = '' as $$
  insert into public.consents
    (clinic_id, contact_id, patient_id, purpose, granted, source, notice_version, evidence)
  values (p_clinic, p_contact, p_patient, p_purpose, p_granted, 'desk', 'desk-v1', auth.uid()::text)
$$;

/**
 * Adds a patient (p_patient null) or edits one. A phone already on file means
 * the new patient is a family member on that number.
 */
create function public.save_patient(
  p_clinic uuid, p_phone text, p_name text, p_relation text default 'self',
  p_birth_year int default null, p_is_minor boolean default false,
  p_guardian boolean default false, p_patient uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_contact uuid;
  v_old public.patients;
  v_id uuid;
begin
  perform app.assert_desk(p_clinic);
  if p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'BAD_PHONE'; end if;

  if p_patient is null then
    if p_is_minor and not p_guardian then raise exception 'GUARDIAN_REQUIRED'; end if;
    insert into public.contacts (clinic_id, phone) values (p_clinic, p_phone)
    on conflict (clinic_id, phone) where phone is not null do update set phone = excluded.phone
    returning id into v_contact;
    insert into public.patients (clinic_id, contact_id, name, relation, birth_year, is_minor)
    values (p_clinic, v_contact, trim(p_name), p_relation, p_birth_year, p_is_minor)
    returning id into v_id;
    if p_is_minor then perform app.add_consent(p_clinic, v_contact, v_id, 'guardian', true); end if;
    return v_id;
  end if;

  select * into v_old from public.patients
  where id = p_patient and clinic_id = p_clinic and merged_into is null;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_is_minor and not v_old.is_minor then
    if not p_guardian then raise exception 'GUARDIAN_REQUIRED'; end if;
    perform app.add_consent(p_clinic, v_old.contact_id, p_patient, 'guardian', true);
  end if;

  if p_phone is distinct from (select phone from public.contacts where id = v_old.contact_id) then
    if exists (select 1 from public.contacts where clinic_id = p_clinic and phone = p_phone) then
      raise exception 'PHONE_IN_USE';
    end if;
    update public.contacts set phone = p_phone where id = v_old.contact_id;
    -- Opt-ins were given for the old number, so they do not carry over.
    perform app.add_consent(p_clinic, v_old.contact_id, null, latest.purpose, false)
    from (
      select distinct on (purpose) purpose, granted from public.consents
      where contact_id = v_old.contact_id and purpose <> 'guardian'
      order by purpose, id desc
    ) latest
    where latest.granted;
    perform app.audit(auth.uid(), p_clinic, 'patient.phone', 'contact', v_old.contact_id::text);
  end if;

  update public.patients
  set name = trim(p_name), relation = p_relation, birth_year = p_birth_year, is_minor = p_is_minor
  where id = p_patient;
  return p_patient;
end $$;

create function public.record_consent(
  p_patient uuid, p_purpose public.consent_purpose, p_granted boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.patients;
begin
  select * into v from public.patients where id = p_patient;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v.clinic_id);
  perform app.add_consent(v.clinic_id, v.contact_id, v.id, p_purpose, p_granted);
  perform app.audit(auth.uid(), v.clinic_id, 'consent.record', 'patient', v.id::text,
    jsonb_build_object('purpose', p_purpose, 'granted', p_granted));
end $$;

/** Moves the second record's visits to the first. Cannot be undone. */
create function public.merge_patients(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.patients where id = p_keep;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  -- Locked in id order so two opposite merges cannot both run.
  perform 1 from public.patients where id in (p_keep, p_drop) order by id for update;
  if p_keep = p_drop or (
    select count(*) from public.patients
    where id in (p_keep, p_drop) and clinic_id = v_clinic and merged_into is null
  ) <> 2 then raise exception 'NOT_FOUND'; end if;

  update public.appointments set patient_id = p_keep where patient_id = p_drop;
  update public.patients set merged_into = p_keep where id = p_drop or merged_into = p_drop;
  perform app.audit(auth.uid(), v_clinic, 'patient.merge', 'patient', p_keep::text,
    jsonb_build_object('merged', p_drop));
end $$;

/** Checks the export permission and records the export. */
create function public.authorize_export(p_clinic uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.memberships
    where clinic_id = p_clinic and user_id = auth.uid() and active
      and (role = 'owner' or (role = 'receptionist' and can_export))
  ) then raise exception 'FORBIDDEN'; end if;
  perform app.audit(auth.uid(), p_clinic, 'export.patients', 'clinic', p_clinic::text);
end $$;

-- Booking --------------------------------------------------------------------

-- Same as before, plus: walk-ins arrive checked in, and merged records cannot be booked.
create or replace function public.create_booking(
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
  v_status public.appointment_status :=
    case when p_hold then 'held' when p_source = 'walk_in' then 'checked_in' else 'booked' end;
  v_expires timestamptz;
begin
  select c.* into v_clinic from public.clinics c
  join public.doctors d on d.clinic_id = c.id where d.id = p_doctor;
  if not found then raise exception 'FORBIDDEN'; end if;
  if coalesce(auth.role(), '') <> 'service_role' and not app.works_desk(v_clinic.id, p_branch) then
    raise exception 'FORBIDDEN';
  end if;
  if v_clinic.status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;
  if exists (select 1 from public.patients where id = p_patient and merged_into is not null) then
    raise exception 'NOT_FOUND';
  end if;

  select * into v_sitting from app.sittings(p_doctor, p_branch, (p_start at time zone v_clinic.timezone)::date) s
  where s.start_at = p_start;
  if not found or v_sitting.end_at <= now() then raise exception 'NOT_A_SLOT'; end if;
  if p_source = 'walk_in'
     and (p_start at time zone v_clinic.timezone)::date <> (now() at time zone v_clinic.timezone)::date
  then raise exception 'NOT_TODAY'; end if;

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

/** The old place is given up only if the new one is taken: both happen or neither. */
create function public.reschedule_appointment(
  p_id uuid, p_doctor uuid, p_branch uuid, p_start timestamptz
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.appointments;
  v_new uuid;
begin
  -- Taken first, in the same order as create_booking, to avoid deadlocks.
  perform pg_advisory_xact_lock(hashtextextended(p_doctor::text, 0));
  select * into v from public.appointments where id = p_id for update;
  if not found or (coalesce(auth.role(), '') <> 'service_role'
                   and not app.works_desk(v.clinic_id, v.branch_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if v.status <> 'booked' then raise exception 'BAD_STATUS_CHANGE'; end if;
  if (v.doctor_id, v.branch_id, v.start_at) = (p_doctor, p_branch, p_start) then
    raise exception 'SAME_TIME';
  end if;

  update public.appointments set status = 'rescheduled' where id = p_id;
  v_new := public.create_booking(p_doctor, p_branch, v.service_id, v.patient_id, p_start, v.source);
  update public.appointments set rescheduled_from = p_id where id = v_new;
  return v_new;
end $$;

/** Check in, call, complete, no-show, cancel. Doctors may do all but cancel, on their own list. */
create function public.set_appointment_status(
  p_id uuid, p_status public.appointment_status
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.appointments;
  v_clinic public.clinics;
  v_seat int;
begin
  if p_status not in ('checked_in', 'with_doctor', 'completed', 'no_show', 'cancelled') then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  select * into v from public.appointments where id = p_id;
  if not found or not (app.works_desk(v.clinic_id, v.branch_id)
                       or (p_status <> 'cancelled' and app.is_own_doctor(v.doctor_id))) then
    raise exception 'FORBIDDEN';
  end if;
  select * into v_clinic from public.clinics where id = v.clinic_id;
  if v_clinic.status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v.doctor_id::text, 0));
  select * into v from public.appointments where id = p_id for update;
  -- Two screens tapping the same button is not an error.
  if v.status = p_status then return; end if;

  if p_status in ('checked_in', 'with_doctor')
     and (v.start_at at time zone v_clinic.timezone)::date <> (now() at time zone v_clinic.timezone)::date
  then raise exception 'NOT_TODAY'; end if;
  if p_status = 'no_show' and v.start_at > now() then raise exception 'TOO_EARLY'; end if;

  -- A no-show gave up the seat, so a late arrival needs a free one.
  v_seat := v.seat;
  if v.status = 'no_show' and v.mode = 'slot' then
    update public.appointments set status = 'expired', hold_expires_at = null
    where doctor_id = v.doctor_id and status = 'held' and hold_expires_at <= now();
    select n into v_seat from generate_series(1, 20) as seats(n)
    where n <= greatest(v.seat, coalesce((
        select max(s.capacity) from app.sittings(
          v.doctor_id, v.branch_id, (v.start_at at time zone v_clinic.timezone)::date) s
        where s.start_at = v.start_at), 1))
      and not exists (
        select 1 from public.appointments a
        where a.doctor_id = v.doctor_id and a.mode = 'slot' and a.seat = seats.n and a.id <> v.id
          and a.status in ('held', 'booked', 'checked_in', 'with_doctor', 'completed')
          and tstzrange(a.start_at, a.block_end_at) && tstzrange(v.start_at, v.block_end_at)
      )
    order by (n <> v.seat), n limit 1;
    if v_seat is null then raise exception 'SLOT_TAKEN'; end if;
  end if;

  update public.appointments
  set status = p_status, seat = v_seat, hold_expires_at = null
  where id = p_id;
end $$;

/** How late a doctor is running today. Patients are told from Phase 5. */
create function public.set_delay(p_doctor uuid, p_branch uuid, p_minutes int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_clinic public.clinics;
  v_today date;
begin
  select c.* into v_clinic from public.clinics c
  join public.doctors d on d.clinic_id = c.id where d.id = p_doctor;
  if not found or not (app.works_desk(v_clinic.id, p_branch) or app.is_own_doctor(p_doctor)) then
    raise exception 'FORBIDDEN';
  end if;
  if v_clinic.status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;
  if p_minutes not between 0 and 240 then raise exception 'BAD_DELAY'; end if;
  v_today := (now() at time zone v_clinic.timezone)::date;

  update public.appointments set delay_min = p_minutes
  where doctor_id = p_doctor and branch_id = p_branch and status in ('booked', 'checked_in')
    and (start_at at time zone v_clinic.timezone)::date = v_today;
  update public.queue_sessions set delay_min = p_minutes
  where doctor_id = p_doctor and branch_id = p_branch
    and (starts_at at time zone v_clinic.timezone)::date = v_today;
  perform app.audit(auth.uid(), v_clinic.id, 'queue.delay', 'doctor', p_doctor::text,
    jsonb_build_object('minutes', p_minutes, 'branch_id', p_branch));
end $$;

-- Live queue -----------------------------------------------------------------
-- The message carries no data. Screens reload through row-level security, so a
-- doctor or a branch-limited receptionist never receives rows they cannot read.

create function app.ping_queue() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'queue:' || new.clinic_id::text, true);
  return null;
end $$;

create trigger appointments_ping
  after insert or update on public.appointments
  for each row execute function app.ping_queue();

create policy clinic_queue_receive on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1 from public.memberships m
      where m.user_id = (select auth.uid()) and m.active
        and (select realtime.topic()) = 'queue:' || m.clinic_id::text
    )
  );

-- Grants ---------------------------------------------------------------------

revoke all on function
  app.block_consent_change(), app.assert_desk(uuid),
  app.add_consent(uuid, uuid, uuid, public.consent_purpose, boolean), app.ping_queue()
  from public;

revoke all on function
  public.save_patient(uuid, text, text, text, int, boolean, boolean, uuid),
  public.record_consent(uuid, public.consent_purpose, boolean),
  public.merge_patients(uuid, uuid),
  public.authorize_export(uuid),
  public.reschedule_appointment(uuid, uuid, uuid, timestamptz),
  public.set_appointment_status(uuid, public.appointment_status),
  public.set_delay(uuid, uuid, int)
  from public, anon, authenticated, service_role;

grant execute on function
  public.save_patient(uuid, text, text, text, int, boolean, boolean, uuid),
  public.record_consent(uuid, public.consent_purpose, boolean),
  public.merge_patients(uuid, uuid),
  public.authorize_export(uuid),
  public.set_appointment_status(uuid, public.appointment_status),
  public.set_delay(uuid, uuid, int)
  to authenticated;
grant execute on function public.reschedule_appointment(uuid, uuid, uuid, timestamptz)
  to authenticated, service_role;
