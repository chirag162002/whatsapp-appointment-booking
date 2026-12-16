-- Before launch: privacy requests, erasure, retention and two-step sign-in.

-- Two-step sign-in ------------------------------------------------------------

-- Runs before every API request: someone who has turned two-step sign-in on can
-- do nothing with a password alone.
create function public.check_request() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' and exists (
    select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified'
  ) then
    raise exception 'MFA_REQUIRED';
  end if;
end $$;
revoke all on function public.check_request() from public;
grant execute on function public.check_request() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'public.check_request';
notify pgrst, 'reload config';

-- Platform powers need it, set up or not.
create or replace function app.is_platform_admin(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = p_user)
    and (p_user is distinct from auth.uid() or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2')
$$;

-- Privacy requests --------------------------------------------------------------

create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  contact_id uuid not null,
  type text not null check (type in ('access', 'correction', 'deletion', 'grievance')),
  status text not null default 'open' check (status in ('open', 'done', 'refused')),
  due_at timestamptz not null default now() + interval '30 days',
  created_by uuid not null,
  created_at timestamptz not null default now(),
  handled_by uuid,
  handled_at timestamptz,
  foreign key (contact_id, clinic_id) references public.contacts (id, clinic_id)
);
create index data_requests_clinic_idx on public.data_requests (clinic_id, status, due_at);

alter table public.data_requests enable row level security;
create policy data_requests_read on public.data_requests for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));
revoke all on public.data_requests from anon, authenticated, service_role;
grant select on public.data_requests to authenticated;

create function public.add_data_request(p_contact uuid, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid; v_id uuid;
begin
  select clinic_id into v_clinic from public.contacts where id = p_contact;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  insert into public.data_requests (clinic_id, contact_id, type, created_by)
  values (v_clinic, p_contact, p_type, auth.uid()) returning id into v_id;
  perform app.audit(auth.uid(), v_clinic, 'privacy.request', 'data_request', v_id::text,
    jsonb_build_object('type', p_type));
end $$;

/** The open request, after checking the caller owns its clinic. */
create function app.owned_request(p_id uuid) returns public.data_requests
language plpgsql security definer set search_path = '' as $$
declare v public.data_requests;
begin
  select * into v from public.data_requests where id = p_id for update;
  if not found or not app.is_member(v.clinic_id, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  return v;
end $$;

create function public.close_data_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.data_requests := app.owned_request(p_id);
begin
  if v.status <> 'open' or p_status not in ('done', 'refused') then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  update public.data_requests set status = p_status, handled_by = auth.uid(), handled_at = now()
  where id = p_id;
  perform app.audit(auth.uid(), v.clinic_id, 'privacy.' || p_status, 'data_request', p_id::text);
end $$;

/** Everything held about one phone number, for the person who asked. */
create function public.export_contact_data(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.data_requests := app.owned_request(p_id);
begin
  perform app.audit(auth.uid(), v.clinic_id, 'privacy.export', 'data_request', p_id::text);
  return jsonb_build_object(
    'contact', (select jsonb_build_object('phone', phone, 'language', language, 'since', created_at)
      from public.contacts where id = v.contact_id),
    'patients', coalesce((select jsonb_agg(jsonb_build_object(
        'name', name, 'birth_year', birth_year, 'relation', relation, 'added', created_at))
      from public.patients where contact_id = v.contact_id), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg(jsonb_build_object(
        'patient', p.name, 'doctor', d.display_name, 'at', a.start_at, 'status', a.status,
        'fee_paise', a.fee_paise) order by a.start_at)
      from public.appointments a
      join public.patients p on p.id = a.patient_id
      join public.doctors d on d.id = a.doctor_id
      where p.contact_id = v.contact_id and a.status not in ('held', 'expired')), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(jsonb_build_object(
        'amount_paise', y.amount_paise, 'method', y.method, 'status', y.status, 'at', y.paid_at))
      from public.payments y
      join public.appointments a on a.id = y.appointment_id
      join public.patients p on p.id = a.patient_id
      where p.contact_id = v.contact_id), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(jsonb_build_object(
        'purpose', purpose, 'granted', granted, 'at', at, 'source', source) order by id)
      from public.consents where contact_id = v.contact_id), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object(
        'direction', m.direction, 'text', m.body, 'at', m.created_at) order by m.id)
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where c.contact_id = v.contact_id), '[]'::jsonb));
end $$;

/**
 * Removes who a phone number was. Appointments and payments stay, without a name,
 * because the clinic's accounts need them. Cannot be undone.
 */
create function public.erase_contact(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.data_requests := app.owned_request(p_id); v_old public.contacts;
begin
  if v.status <> 'open' or v.type <> 'deletion' then raise exception 'BAD_STATUS_CHANGE'; end if;
  if exists (
    select 1 from public.appointments a
    join public.patients p on p.id = a.patient_id
    where p.contact_id = v.contact_id and a.start_at > now()
      and a.status in ('held', 'booked', 'checked_in', 'with_doctor')
  ) then
    raise exception 'HAS_UPCOMING';
  end if;
  select * into v_old from public.contacts where id = v.contact_id for update;

  delete from public.messages m using public.conversations c
  where c.id = m.conversation_id and c.contact_id = v.contact_id;
  update public.conversations set state = '{}', mode = 'bot', unread = false
  where contact_id = v.contact_id;
  delete from public.webhook_events
  where clinic_id = v.clinic_id
    and sender in (v_old.wa_user_id, v_old.phone, ltrim(v_old.phone, '+'));
  update public.notices set done_at = now() where contact_id = v.contact_id and done_at is null;
  update public.follow_ups f set status = 'cancelled' from public.patients p
  where p.id = f.patient_id and p.contact_id = v.contact_id and f.status = 'scheduled';
  update public.patients set name = 'Erased', birth_year = null where contact_id = v.contact_id;
  -- A contact needs some identifier; this one reaches nobody.
  update public.contacts set phone = null, wa_user_id = 'erased:' || id, opted_out_at = now()
  where id = v.contact_id;

  update public.data_requests set status = 'done', handled_by = auth.uid(), handled_at = now()
  where id = p_id;
  perform app.audit(auth.uid(), v.clinic_id, 'privacy.erase', 'data_request', p_id::text);
end $$;

revoke all on function app.owned_request(uuid) from public;
revoke all on function
  public.add_data_request(uuid, text), public.close_data_request(uuid, text),
  public.export_contact_data(uuid), public.erase_contact(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.add_data_request(uuid, text), public.close_data_request(uuid, text),
  public.export_contact_data(uuid), public.erase_contact(uuid)
  to authenticated;

-- Retention --------------------------------------------------------------------

/** See docs/SECURITY_COMPLIANCE.md. Patients are not erased automatically. */
create function app.apply_retention(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.messages where created_at < p_now - interval '1 year';
  -- Webhook bodies go after 30 days; that they arrived is kept for a year.
  update public.webhook_events
  set payload = jsonb_build_object('type', payload -> 'type')
  where processed_at < p_now - interval '30 days' and payload - 'type' <> '{}'::jsonb;
  delete from public.webhook_events where received_at < p_now - interval '1 year';
  delete from cron.job_run_details where start_time < p_now - interval '7 days';
end $$;
revoke all on function app.apply_retention(timestamptz) from public;

-- 03:00 in India.
select cron.schedule('retention', '30 21 * * *', 'select app.apply_retention()');
