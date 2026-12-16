-- Reminders, appointment alerts, the staff inbox, follow-ups, broadcasts and monitoring.

alter table public.clinics
  add column remind_24h boolean not null default true,
  add column remind_2h boolean not null default true;
alter table public.appointments add column confirmed_at timestamptz;
alter table public.conversations add column unread boolean not null default false;

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  doctor_id uuid not null,
  due_on date not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'sent', 'cancelled', 'skipped')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id),
  foreign key (doctor_id, clinic_id) references public.doctors (id, clinic_id)
);
create index follow_ups_due_idx on public.follow_ups (clinic_id, status, due_on);

create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id),
  body text not null,
  recipients int not null default 0,
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index broadcasts_clinic_idx on public.broadcasts (clinic_id, created_at desc);

-- Something a patient should be told. The job runner turns each into a template message.
create table public.notices (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  contact_id uuid not null,
  kind text not null check (kind in ('confirmation', 'details', 'rescheduled', 'cancelled', 'delay',
    'reminder24', 'reminder2', 'followup', 'broadcast')),
  appointment_id uuid references public.appointments (id),
  follow_up_id uuid references public.follow_ups (id),
  broadcast_id uuid references public.broadcasts (id),
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  -- Why it could not be sent, so staff can phone instead.
  problem text,
  handled_at timestamptz,
  attempts int not null default 0,
  locked_until timestamptz not null default '-infinity',
  foreign key (contact_id, clinic_id) references public.contacts (id, clinic_id)
);
create index notices_due_idx on public.notices (id) where done_at is null;
create index notices_problem_idx on public.notices (clinic_id)
  where problem is not null and handled_at is null;

alter table public.messages
  add column kind text,
  add column appointment_id uuid references public.appointments (id),
  add column broadcast_id uuid references public.broadcasts (id),
  add column handled_at timestamptz;
create index messages_appointment_idx on public.messages (appointment_id) where appointment_id is not null;
create index messages_problem_idx on public.messages (clinic_id, created_at)
  where status in ('failed', 'unknown') and handled_at is null;

-- Permissions ----------------------------------------------------------------

alter table public.follow_ups enable row level security;
alter table public.broadcasts enable row level security;
alter table public.notices enable row level security;

create policy follow_ups_read on public.follow_ups for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[])
    or app.is_own_doctor(doctor_id));
create policy broadcasts_read on public.broadcasts for select to authenticated
  using (app.is_member(clinic_id, array['owner']::public.member_role[]));
create policy notices_read on public.notices for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));

revoke all on public.follow_ups, public.broadcasts, public.notices
  from anon, authenticated, service_role;
grant select on public.follow_ups, public.broadcasts, public.notices to authenticated;
grant select, insert, update, delete on public.follow_ups, public.broadcasts, public.notices
  to service_role;
grant update (confirmed_at) on public.appointments to service_role;

-- What happens to an appointment -----------------------------------------------

create function app.add_notice(p_kind text, p_appointment public.appointments, p_key text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.notices (clinic_id, contact_id, kind, appointment_id, dedupe_key)
  select p_appointment.clinic_id, p.contact_id, p_kind, p_appointment.id, p_key
  from public.patients p where p.id = p_appointment.patient_id
  on conflict (dedupe_key) do nothing
$$;

create function app.appointment_notices() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Anything still waiting about an appointment that is over must not go out.
  if tg_op = 'UPDATE' and old.status in ('booked', 'checked_in')
     and new.status not in ('booked', 'checked_in') then
    update public.messages set status = 'cancelled'
    where appointment_id = new.id and status = 'queued' and kind is distinct from 'cancelled';
    update public.notices set done_at = now()
    where appointment_id = new.id and done_at is null and kind <> 'cancelled';
  end if;

  -- Only staff changes are announced. Patients doing it in chat are answered there.
  if auth.uid() is null then return null; end if;

  if tg_op = 'INSERT' then
    if new.status = 'booked' then
      perform app.add_notice('confirmation', new, 'confirmation:' || new.id);
    end if;
    return null;
  end if;

  if old.rescheduled_from is null and new.rescheduled_from is not null then
    perform app.add_notice('rescheduled', new, 'rescheduled:' || new.id);
  end if;
  if old.status in ('booked', 'checked_in') and new.status = 'cancelled' then
    perform app.add_notice('cancelled', new, 'cancelled:' || new.id);
  end if;
  if new.status = 'booked' and new.delay_min <> old.delay_min then
    update public.notices set done_at = now()
    where appointment_id = new.id and kind = 'delay' and done_at is null;
    update public.messages set status = 'cancelled'
    where appointment_id = new.id and kind = 'delay' and status = 'queued';
    if new.delay_min > 0 then
      perform app.add_notice('delay', new, 'delay:' || new.id || ':' || gen_random_uuid());
    end if;
  end if;
  return null;
end $$;

create trigger appointments_notices
  after insert or update on public.appointments
  for each row execute function app.appointment_notices();

-- Reminders --------------------------------------------------------------------

/** A reminder due at night moves: the day-before one to 20:00, the 2-hour one to 08:00. */
create function app.queue_reminders(p_now timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notices (clinic_id, contact_id, kind, appointment_id, dedupe_key)
  select d.clinic_id, d.contact_id, k.kind, d.id, k.kind || ':' || d.id
  from (
    select a.id, a.clinic_id, a.start_at, a.created_at, p.contact_id, c.remind_24h, c.remind_2h,
      p_now at time zone c.timezone as local_now,
      a.start_at at time zone c.timezone as local_start,
      (a.start_at - interval '24 hours') at time zone c.timezone as due24,
      (a.start_at - interval '2 hours') at time zone c.timezone as due2
    from public.appointments a
    join public.patients p on p.id = a.patient_id
    join public.clinics c on c.id = a.clinic_id and c.status = 'active'
    where a.status = 'booked' and a.start_at > p_now and a.start_at <= p_now + interval '40 hours'
  ) d
  cross join lateral (
    select 'reminder24' as kind
    where d.remind_24h
      -- Booked less than a day ahead: no day-before reminder.
      and d.created_at <= d.start_at - interval '24 hours'
      and d.start_at > p_now + interval '2 hours'
      and d.local_now >= case
        when d.due24::time >= '21:00' then d.due24::date + time '20:00'
        when d.due24::time < '08:00' then d.due24::date - 1 + time '20:00'
        else d.due24 end
    union all
    select 'reminder2'
    from (select case
        when d.due2::time >= '21:00' then d.due2::date + 1 + time '08:00'
        when d.due2::time < '08:00' then d.due2::date + time '08:00'
        else d.due2 end as at) moved
    where d.remind_2h
      and d.created_at <= d.start_at - interval '2 hours'
      and moved.at < d.local_start
      and d.local_now >= moved.at
  ) k
  where d.local_now::time >= '08:00' and d.local_now::time < '21:00'
  on conflict (dedupe_key) do nothing;

  insert into public.notices (clinic_id, contact_id, kind, follow_up_id, dedupe_key)
  select f.clinic_id, p.contact_id, 'followup', f.id, 'followup:' || f.id
  from public.follow_ups f
  join public.patients p on p.id = f.patient_id
  join public.clinics c on c.id = f.clinic_id and c.status = 'active'
  where f.status = 'scheduled'
    and f.due_on <= (p_now at time zone c.timezone)::date
    and (p_now at time zone c.timezone)::time >= '10:00'
    and (p_now at time zone c.timezone)::time < '21:00'
  on conflict (dedupe_key) do nothing;
end $$;

/** The same, callable by the server. The simulator passes a later time to fast-forward. */
create function public.queue_reminders(p_now timestamptz default now()) returns void
language sql security definer set search_path = '' as $$
  select app.queue_reminders(p_now)
$$;

create function public.claim_notices(p_limit int) returns setof public.notices
language sql security definer set search_path = '' as $$
  update public.notices n
  set locked_until = now() + interval '2 minutes', attempts = n.attempts + 1
  where n.id in (
    select q.id from public.notices q
    where q.done_at is null and q.locked_until <= now() and q.attempts < 6
    order by q.id limit p_limit
    for update skip locked
  )
  returning n.*
$$;

-- A number with an account problem is paused until it is fixed.
create or replace function public.claim_messages(p_limit int) returns setof public.messages
language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set status = 'unknown', locked_until = null
  where status = 'sending' and locked_until < now();
  update public.messages set status = 'cancelled'
  where status = 'queued' and send_before < now();

  return query
  update public.messages m
  set status = 'sending', attempts = m.attempts + 1, locked_until = now() + interval '2 minutes'
  where m.id in (
    select q.id from public.messages q
    where q.status = 'queued' and q.next_attempt_at <= now()
      and not exists (
        select 1 from public.whatsapp_accounts w
        where w.clinic_id = q.clinic_id and w.status = 'problem'
      )
      and not exists (
        select 1 from public.messages older
        where older.conversation_id = q.conversation_id and older.id < q.id
          -- One scheduled for later does not hold back what is due now.
          and (older.status = 'sending'
            or (older.status = 'queued' and older.next_attempt_at <= now()))
      )
    order by q.id
    limit p_limit
    for update skip locked
  )
  returning m.*;
end $$;

-- Inbox ------------------------------------------------------------------------

/** A new message marks the chat unread; any message change refreshes open screens. */
create function app.message_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.conversations
    set updated_at = now(), unread = unread or new.direction = 'in'
    where id = new.conversation_id;
  end if;
  perform realtime.send('{}'::jsonb, 'changed', 'queue:' || new.clinic_id::text, true);
  return null;
end $$;

create trigger messages_changed
  after insert or update of status on public.messages
  for each row execute function app.message_changed();

/** The clinic of a chat, after checking the caller works its desk. */
create function app.desk_conversation(p_conversation uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.conversations where id = p_conversation;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  return v_clinic;
end $$;

create function public.mark_read(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.desk_conversation(p_conversation);
  update public.conversations set unread = false where id = p_conversation;
end $$;

create function public.take_over(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.desk_conversation(p_conversation);
  update public.conversations set mode = 'human', unread = false, updated_at = now()
  where id = p_conversation;
end $$;

/** Free text from staff, allowed only within 24 hours of the patient's last message. */
create function public.send_reply(p_conversation uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_clinic uuid := app.desk_conversation(p_conversation);
  v_last timestamptz;
  v_body text := trim(p_body);
begin
  if length(v_body) not between 1 and 1000 then raise exception 'BAD_MESSAGE'; end if;
  select last_inbound_at into v_last from public.conversations where id = p_conversation;
  if v_last is null or v_last < now() - interval '24 hours' then
    raise exception 'OUTSIDE_WINDOW';
  end if;
  update public.conversations set mode = 'human', unread = false where id = p_conversation;
  insert into public.messages
    (clinic_id, conversation_id, direction, payload, body, status, send_before, kind)
  values (v_clinic, p_conversation, 'out',
    jsonb_build_object('type', 'text', 'text', jsonb_build_object('body', v_body)),
    v_body, 'queued', v_last + interval '24 hours', 'staff');
end $$;

/** The template staff may send by hand: an upcoming appointment's details. */
create function public.send_details(p_appointment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.appointments;
begin
  select * into v from public.appointments where id = p_appointment;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v.clinic_id);
  if v.status <> 'booked' or v.start_at < now() then raise exception 'BAD_STATUS_CHANGE'; end if;
  -- One a minute, however often the button is pressed.
  perform app.add_notice('details', v,
    'details:' || v.id || ':' || floor(extract(epoch from now()) / 60));
end $$;

create function public.retry_message(p_message bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.messages;
begin
  select * into v from public.messages where id = p_message for update;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v.clinic_id);
  if v.direction <> 'out' or v.status not in ('failed', 'unknown') then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  -- Never a reminder or notice about an appointment that has since changed.
  if v.appointment_id is not null and not exists (
    select 1 from public.appointments a
    where a.id = v.appointment_id and a.start_at > now()
      and (a.status in ('booked', 'checked_in') or v.kind = 'cancelled')
  ) then raise exception 'STALE'; end if;
  update public.messages
  set status = 'queued', attempts = 0, next_attempt_at = now(),
    send_before = now() + interval '1 hour', error_code = null, handled_at = null
  where id = p_message;
end $$;

/** Staff have phoned the patient, or decided nothing more is needed. */
create function public.mark_handled(p_message bigint default null, p_notice bigint default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  if p_message is not null then
    select clinic_id into v_clinic from public.messages where id = p_message;
  else
    select clinic_id into v_clinic from public.notices where id = p_notice;
  end if;
  if v_clinic is null then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  update public.messages set handled_at = now() where id = p_message;
  update public.notices set handled_at = now() where id = p_notice;
end $$;

-- Follow-ups and broadcasts ------------------------------------------------------

create function public.schedule_follow_up(p_patient uuid, p_doctor uuid, p_due date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_clinic public.clinics; v_id uuid;
begin
  select c.* into v_clinic from public.clinics c
  join public.patients p on p.clinic_id = c.id and p.merged_into is null
  join public.doctors d on d.clinic_id = c.id and d.id = p_doctor
  where p.id = p_patient;
  if not found then raise exception 'FORBIDDEN'; end if;
  if not (app.is_member(v_clinic.id, array['owner', 'receptionist']::public.member_role[])
          or app.is_own_doctor(p_doctor)) then
    raise exception 'FORBIDDEN';
  end if;
  if v_clinic.status <> 'active' then raise exception 'CLINIC_SUSPENDED'; end if;
  if p_due <= (now() at time zone v_clinic.timezone)::date
     or p_due > (now() at time zone v_clinic.timezone)::date + 730 then
    raise exception 'BAD_DATE';
  end if;
  insert into public.follow_ups (clinic_id, patient_id, doctor_id, due_on, created_by)
  values (v_clinic.id, p_patient, p_doctor, p_due, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create function public.cancel_follow_up(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.follow_ups;
begin
  select * into v from public.follow_ups where id = p_id;
  if not found or not (
    app.is_member(v.clinic_id, array['owner', 'receptionist']::public.member_role[])
    or app.is_own_doctor(v.doctor_id)
  ) then raise exception 'FORBIDDEN'; end if;
  update public.follow_ups set status = 'cancelled' where id = p_id and status = 'scheduled';
  update public.notices set done_at = now() where follow_up_id = p_id and done_at is null;
end $$;

/**
 * Contacts whose latest marketing choice is yes. A yes recorded for a child does
 * not count: nothing is marketed to children.
 */
create function app.marketing_audience(p_clinic uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.contacts c
  where c.clinic_id = p_clinic and c.opted_out_at is null
    and exists (
      select 1 from (
        select x.granted, x.patient_id from public.consents x
        where x.contact_id = c.id and x.purpose = 'marketing'
        order by x.id desc limit 1
      ) latest
      left join public.patients p on p.id = latest.patient_id
      where latest.granted and not coalesce(p.is_minor, false)
    )
$$;

create function app.assert_owner(p_clinic uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_clinic, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if (select status from public.clinics where id = p_clinic) <> 'active' then
    raise exception 'CLINIC_SUSPENDED';
  end if;
end $$;

create function public.broadcast_audience(p_clinic uuid) returns int
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_owner(p_clinic);
  return (select count(*) from app.marketing_audience(p_clinic));
end $$;

create function public.send_broadcast(p_clinic uuid, p_body text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count int;
  -- Template values may not hold line breaks or runs of spaces.
  v_body text := trim(regexp_replace(p_body, '\s+', ' ', 'g'));
begin
  perform app.assert_owner(p_clinic);
  if length(v_body) not between 1 and 500 then raise exception 'BAD_MESSAGE'; end if;
  -- Serialised, so a double click cannot send twice.
  perform pg_advisory_xact_lock(hashtextextended('broadcast:' || p_clinic::text, 0));
  if exists (
    select 1 from public.broadcasts
    where clinic_id = p_clinic and body = v_body and created_at > now() - interval '1 day'
  ) then raise exception 'ALREADY_SENT'; end if;

  insert into public.broadcasts (clinic_id, body, created_by)
  values (p_clinic, v_body, auth.uid()) returning id into v_id;
  insert into public.notices (clinic_id, contact_id, kind, broadcast_id, dedupe_key)
  select p_clinic, a, 'broadcast', v_id, 'broadcast:' || v_id || ':' || a
  from app.marketing_audience(p_clinic) a;
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'NO_AUDIENCE'; end if;
  update public.broadcasts set recipients = v_count where id = v_id;
  perform app.audit(auth.uid(), p_clinic, 'broadcast.send', 'broadcast', v_id::text,
    jsonb_build_object('recipients', v_count));
  return v_count;
end $$;

-- Settings ---------------------------------------------------------------------

create function public.save_notification_settings(
  p_clinic uuid, p_remind_24h boolean, p_remind_2h boolean, p_cancel_cutoff_min int
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_owner(p_clinic);
  update public.clinics
  set remind_24h = p_remind_24h, remind_2h = p_remind_2h, cancel_cutoff_min = p_cancel_cutoff_min
  where id = p_clinic;
  perform app.audit(auth.uid(), p_clinic, 'settings.notifications', 'clinic', p_clinic::text,
    jsonb_build_object('remind_24h', p_remind_24h, 'remind_2h', p_remind_2h,
      'cancel_cutoff_min', p_cancel_cutoff_min));
end $$;

/** The owner says the account problem is fixed; waiting messages go out again. */
create function public.resume_sending(p_clinic uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_owner(p_clinic);
  update public.whatsapp_accounts set status = 'connected', status_note = ''
  where clinic_id = p_clinic;
  perform app.audit(auth.uid(), p_clinic, 'whatsapp.resume', 'clinic', p_clinic::text);
end $$;

-- Monitoring -------------------------------------------------------------------

create function public.queue_health()
returns table (oldest_seconds int, sent int, failed int, problem_accounts int)
language sql stable security definer set search_path = '' as $$
  select
    coalesce(extract(epoch from now() - least(
      (select min(received_at) from public.webhook_events where processed_at is null),
      (select min(next_attempt_at) from public.messages m where m.status = 'queued'
         and m.next_attempt_at <= now()
         and not exists (select 1 from public.whatsapp_accounts w
                         where w.clinic_id = m.clinic_id and w.status = 'problem')),
      (select min(created_at) from public.notices where done_at is null and attempts < 6)
    )), 0)::int,
    (select count(*) from public.messages where direction = 'out'
       and created_at > now() - interval '15 minutes')::int,
    (select count(*) from public.messages where direction = 'out' and status in ('failed', 'unknown')
       and created_at > now() - interval '15 minutes')::int,
    (select count(*) from public.whatsapp_accounts where status = 'problem')::int
$$;

create or replace function app.kick_jobs() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if not exists (
       select 1 from public.webhook_events where processed_at is null and locked_until <= now())
     and not exists (
       select 1 from public.messages where status = 'queued' and next_attempt_at <= now())
     and not exists (
       select 1 from public.notices where done_at is null and locked_until <= now() and attempts < 6)
  then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'jobs_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/api/jobs/drain',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 5000);
end $$;

create function app.kick_monitor() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'jobs_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/api/jobs/monitor',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 5000);
end $$;

select cron.schedule('reminders', '* * * * *', 'select app.queue_reminders(now())');
select cron.schedule('monitor', '*/5 * * * *', 'select app.kick_monitor()');

-- Grants -----------------------------------------------------------------------

revoke all on function
  app.add_notice(text, public.appointments, text), app.appointment_notices(),
  app.queue_reminders(timestamptz), app.message_changed(), app.desk_conversation(uuid),
  app.marketing_audience(uuid), app.assert_owner(uuid), app.kick_monitor()
  from public;

revoke all on function
  public.queue_reminders(timestamptz), public.claim_notices(int), public.mark_read(uuid),
  public.take_over(uuid), public.send_reply(uuid, text), public.send_details(uuid),
  public.retry_message(bigint), public.mark_handled(bigint, bigint),
  public.schedule_follow_up(uuid, uuid, date), public.cancel_follow_up(uuid),
  public.broadcast_audience(uuid), public.send_broadcast(uuid, text),
  public.save_notification_settings(uuid, boolean, boolean, int), public.resume_sending(uuid),
  public.queue_health()
  from public, anon, authenticated, service_role;
grant execute on function
  public.queue_reminders(timestamptz), public.claim_notices(int), public.queue_health()
  to service_role;
grant execute on function
  public.mark_read(uuid), public.take_over(uuid), public.send_reply(uuid, text),
  public.send_details(uuid), public.retry_message(bigint), public.mark_handled(bigint, bigint),
  public.schedule_follow_up(uuid, uuid, date), public.cancel_follow_up(uuid),
  public.broadcast_audience(uuid), public.send_broadcast(uuid, text),
  public.save_notification_settings(uuid, boolean, boolean, int), public.resume_sending(uuid)
  to authenticated;
