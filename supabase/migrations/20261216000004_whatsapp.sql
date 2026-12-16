-- WhatsApp: accounts, webhook events, conversations, messages and the job runner.
-- The webhook_events and messages tables are themselves the queues.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

alter table public.clinics
  add column cancel_cutoff_min int not null default 120 check (cancel_cutoff_min between 0 and 2880);

create table public.whatsapp_accounts (
  clinic_id uuid primary key references public.clinics (id),
  waba_id text not null,
  phone_number_id text not null unique,
  display_phone text not null default '',
  status text not null default 'connected' check (status in ('connected', 'problem')),
  status_note text not null default '',
  flow_id text,
  connected_at timestamptz not null default now()
);

-- Ciphertext only, and no access for signed-in users at all.
create table public.whatsapp_secrets (
  clinic_id uuid primary key references public.whatsapp_accounts (clinic_id) on delete cascade,
  token_ciphertext text not null
);

create table public.templates (
  clinic_id uuid not null references public.clinics (id),
  name text not null,
  language text not null check (language in ('en', 'hi')),
  category text not null,
  status text not null default 'PENDING',
  rejection_reason text not null default '',
  primary key (clinic_id, name, language)
);

create table public.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null default 'whatsapp',
  event_key text not null,
  clinic_id uuid references public.clinics (id),
  -- Events from one sender are handled one at a time, in order.
  sender text not null default '',
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  attempts int not null default 0,
  locked_until timestamptz not null default '-infinity',
  error text,
  unique (provider, event_key)
);
create index webhook_events_due_idx on public.webhook_events (clinic_id, sender, id)
  where processed_at is null;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  contact_id uuid not null unique,
  mode text not null default 'bot' check (mode in ('bot', 'human')),
  state jsonb not null default '{}',
  last_inbound_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, clinic_id),
  foreign key (contact_id, clinic_id) references public.contacts (id, clinic_id)
);
create index conversations_human_idx on public.conversations (clinic_id) where mode = 'human';

create type public.message_status as enum
  ('received', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'unknown', 'cancelled');

-- Both directions. Outgoing rows with status 'queued' are the outbox.
create table public.messages (
  id bigint generated always as identity primary key,
  clinic_id uuid not null,
  conversation_id uuid not null,
  direction text not null check (direction in ('in', 'out')),
  payload jsonb not null,
  -- What a person would read, for the inbox.
  body text not null default '',
  -- One message per cause, however often the cause is processed.
  dedupe_key text unique,
  wa_message_id text unique,
  status public.message_status not null,
  -- Sent because we chose to, not as an answer. STOP cancels these.
  business_initiated boolean not null default false,
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  send_before timestamptz,
  locked_until timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  foreign key (conversation_id, clinic_id) references public.conversations (id, clinic_id)
);
create index messages_thread_idx on public.messages (conversation_id, id);
create index messages_due_idx on public.messages (next_attempt_at) where status in ('queued', 'sending');

-- Permissions ---------------------------------------------------------------

alter table public.whatsapp_accounts enable row level security;
alter table public.whatsapp_secrets enable row level security;
alter table public.templates enable row level security;
alter table public.webhook_events enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy whatsapp_accounts_read on public.whatsapp_accounts for select to authenticated
  using (app.is_member(clinic_id));
create policy templates_read on public.templates for select to authenticated
  using (app.is_member(clinic_id, array['owner']::public.member_role[]));
create policy conversations_read on public.conversations for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));
create policy messages_read on public.messages for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));

revoke all on public.whatsapp_accounts, public.whatsapp_secrets, public.templates,
  public.webhook_events, public.conversations, public.messages
  from anon, authenticated, service_role;
grant select on public.whatsapp_accounts, public.templates, public.conversations, public.messages
  to authenticated;
grant select, insert, update, delete on public.whatsapp_accounts, public.whatsapp_secrets,
  public.templates, public.webhook_events, public.conversations, public.messages to service_role;
grant update on public.contacts, public.patients to service_role;
grant select on public.consents to service_role;

-- Queues ---------------------------------------------------------------------

/**
 * The oldest waiting event of each sender, leased for a minute. A second worker
 * sees the same oldest row, finds it locked, and leaves that sender alone.
 */
create function public.claim_events(p_limit int) returns setof public.webhook_events
language sql security definer set search_path = '' as $$
  update public.webhook_events e
  set locked_until = now() + interval '1 minute', attempts = e.attempts + 1
  where e.id in (
    select w.id from public.webhook_events w
    where w.processed_at is null and w.locked_until <= now()
      and not exists (
        select 1 from public.webhook_events older
        where older.processed_at is null and older.id < w.id
          and older.clinic_id is not distinct from w.clinic_id and older.sender = w.sender
      )
    order by w.id
    limit p_limit
    for update skip locked
  )
  returning e.*
$$;

/** Saves what the bot decided, its replies and "done" together, or none of them. */
create function public.finish_event(
  p_event bigint, p_conversation uuid, p_state jsonb, p_mode text, p_replies jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  if p_conversation is not null then
    update public.conversations
    set state = p_state, mode = p_mode, updated_at = now()
    where id = p_conversation returning clinic_id into v_clinic;

    insert into public.messages
      (clinic_id, conversation_id, direction, payload, body, dedupe_key, status, send_before)
    select v_clinic, p_conversation, 'out', r.value -> 'payload', r.value ->> 'body',
      'reply:' || p_event || ':' || r.ordinality, 'queued', now() + interval '23 hours'
    from jsonb_array_elements(p_replies) with ordinality r
    on conflict (dedupe_key) do nothing;
  end if;
  update public.webhook_events set processed_at = now(), error = null where id = p_event;
end $$;

/**
 * Leases due messages: at most one per conversation, so replies keep their order.
 * A send that never reported back may have reached Meta, so it is not repeated.
 */
create function public.claim_messages(p_limit int) returns setof public.messages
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

-- Patient actions from the chat ------------------------------------------------

/** Cancels only the sender's own appointment, and only before the clinic's cutoff. */
create function public.cancel_by_patient(p_appointment uuid, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  select a.status, a.start_at, c.cancel_cutoff_min into v
  from public.appointments a
  join public.patients p on p.id = a.patient_id and p.contact_id = p_contact
  join public.clinics c on c.id = a.clinic_id
  where a.id = p_appointment
  for update of a;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v.status = 'cancelled' then return; end if;
  -- A hold the patient backs out of is released, whatever the time.
  if v.status = 'held' then
    update public.appointments set status = 'cancelled', hold_expires_at = null
    where id = p_appointment;
    return;
  end if;
  if v.status <> 'booked' then raise exception 'BAD_STATUS_CHANGE'; end if;
  if v.start_at - make_interval(mins => v.cancel_cutoff_min) < now() then
    raise exception 'TOO_LATE';
  end if;
  update public.appointments set status = 'cancelled' where id = p_appointment;
end $$;

/** Staff have finished talking; the bot answers again. */
create function public.hand_back(p_conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.conversations where id = p_conversation;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  -- Consent already given is kept; only the half-finished step is dropped.
  update public.conversations
  set mode = 'bot', state = jsonb_strip_nulls(jsonb_build_object('agreed', state -> 'agreed')),
    updated_at = now()
  where id = p_conversation;
end $$;

/** What the public privacy page may show about a clinic. */
create function public.public_clinic(p_slug text)
returns table (name text, phone text)
language sql stable security definer set search_path = '' as $$
  select c.name,
    coalesce((select b.phone from public.branches b
              where b.clinic_id = c.id and b.active and b.phone <> ''
              order by b.name limit 1), '')
  from public.clinics c where c.slug = p_slug
$$;

revoke all on function
  public.claim_events(int), public.claim_messages(int),
  public.finish_event(bigint, uuid, jsonb, text, jsonb),
  public.cancel_by_patient(uuid, uuid), public.hand_back(uuid), public.public_clinic(text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.claim_events(int), public.claim_messages(int),
  public.finish_event(bigint, uuid, jsonb, text, jsonb),
  public.cancel_by_patient(uuid, uuid)
  to service_role;
grant execute on function public.hand_back(uuid) to authenticated;
grant execute on function public.public_clinic(text) to anon, authenticated, service_role;

-- Schedules ------------------------------------------------------------------

/**
 * Calls the app's job runner when something is waiting. Needs two Vault secrets,
 * app_url and jobs_secret; without them it does nothing.
 */
create function app.kick_jobs() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  if not exists (
       select 1 from public.webhook_events where processed_at is null and locked_until <= now())
     and not exists (
       select 1 from public.messages where status = 'queued' and next_attempt_at <= now())
  then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'jobs_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/api/jobs/drain',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 5000);
end $$;
revoke all on function app.kick_jobs() from public;

select cron.schedule('drain', '10 seconds', 'select app.kick_jobs()');
select cron.schedule('holds', '* * * * *', $$
  update public.appointments set status = 'expired', hold_expires_at = null
  where status = 'held' and hold_expires_at <= now()
$$);
