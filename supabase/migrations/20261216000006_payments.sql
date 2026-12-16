-- Payments: each clinic's own Razorpay account, desk payments, receipts and refunds.
-- The platform never holds money. All amounts are integer paise.

alter table public.clinics
  add column pay_mode text not null default 'clinic'
    check (pay_mode in ('clinic', 'optional', 'required')),
  add column last_receipt_no int not null default 0;
alter table public.appointments add constraint appointments_id_clinic unique (id, clinic_id);

create table public.razorpay_accounts (
  clinic_id uuid primary key references public.clinics (id),
  -- Names the clinic in its webhook address. Not a secret: the signature is.
  public_id uuid not null unique default gen_random_uuid(),
  key_id text not null,
  mode text not null check (mode in ('test', 'live', 'simulator')),
  connected_at timestamptz not null default now()
);

create table public.razorpay_secrets (
  clinic_id uuid primary key references public.razorpay_accounts (clinic_id) on delete cascade,
  ciphertext text not null
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  appointment_id uuid not null,
  method text not null check (method in ('online', 'cash', 'upi', 'card')),
  amount_paise int not null check (amount_paise > 0),
  status text not null default 'created'
    check (status in ('created', 'paid', 'expired', 'cancelled', 'failed')),
  razorpay_link_id text unique,
  link_url text,
  razorpay_payment_id text unique,
  receipt_no int,
  -- Something a person must look at. Money is never moved automatically.
  attention text check (attention in ('slot_gone', 'refund_due', 'paid_twice', 'amount_mismatch')),
  -- Asked for in the chat, where the link is sent as a reply.
  chat boolean not null default false,
  link_closed boolean not null default false,
  attempts int not null default 0,
  locked_until timestamptz not null default '-infinity',
  created_by uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (id, clinic_id),
  unique (clinic_id, receipt_no),
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id)
);
create index payments_appointment_idx on public.payments (appointment_id);
create index payments_clinic_idx on public.payments (clinic_id, created_at desc);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  payment_id uuid not null,
  amount_paise int not null check (amount_paise > 0),
  status text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  razorpay_refund_id text unique,
  attempts int not null default 0,
  locked_until timestamptz not null default '-infinity',
  requested_by uuid,
  created_at timestamptz not null default now(),
  foreign key (payment_id, clinic_id) references public.payments (id, clinic_id)
);
create index refunds_payment_idx on public.refunds (payment_id);

alter table public.notices add column payment_id uuid references public.payments (id);
alter table public.notices drop constraint notices_kind_check;
alter table public.notices add constraint notices_kind_check check (kind in ('confirmation',
  'details', 'rescheduled', 'cancelled', 'delay', 'reminder24', 'reminder2', 'followup',
  'broadcast', 'paylink', 'receipt'));

-- Permissions ----------------------------------------------------------------

alter table public.razorpay_accounts enable row level security;
alter table public.razorpay_secrets enable row level security;
alter table public.payments enable row level security;
alter table public.refunds enable row level security;

create policy razorpay_accounts_read on public.razorpay_accounts for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));
create policy payments_read on public.payments for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));
create policy refunds_read on public.refunds for select to authenticated
  using (app.is_member(clinic_id, array['owner', 'receptionist']::public.member_role[]));

revoke all on public.razorpay_accounts, public.razorpay_secrets, public.payments, public.refunds
  from anon, authenticated, service_role;
grant select on public.razorpay_accounts, public.payments, public.refunds to authenticated;
grant select, insert, update, delete on public.razorpay_accounts, public.razorpay_secrets,
  public.payments, public.refunds to service_role;

-- A payment that arrives after its hold lapsed may still take the free place.
create or replace function app.check_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> old.status and not (
       (old.status = 'held' and new.status in ('booked', 'expired', 'cancelled'))
    or (old.status = 'expired' and new.status = 'booked')
    or (old.status = 'booked' and new.status in ('checked_in', 'cancelled', 'rescheduled', 'no_show'))
    or (old.status = 'checked_in' and new.status in ('with_doctor', 'cancelled', 'no_show'))
    or (old.status = 'with_doctor' and new.status = 'completed')
    or (old.status = 'no_show' and new.status = 'checked_in')
  ) then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  return new;
end $$;

-- Money follows the appointment.
create function app.appointment_payments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.rescheduled_from is null and new.rescheduled_from is not null then
    update public.payments set appointment_id = new.id where appointment_id = new.rescheduled_from;
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.payments set status = 'cancelled' where appointment_id = new.id and status = 'created';
    update public.payments p set attention = 'refund_due'
    where p.appointment_id = new.id and p.status = 'paid'
      and p.amount_paise > coalesce((select sum(r.amount_paise) from public.refunds r
        where r.payment_id = p.id and r.status <> 'failed'), 0);
  end if;
  return null;
end $$;

create trigger appointments_payments
  after update on public.appointments
  for each row execute function app.appointment_payments();

-- Helpers --------------------------------------------------------------------

/** Paid and not refunded, for one appointment. */
create function app.paid_paise(p_appointment uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.amount_paise - coalesce((select sum(r.amount_paise) from public.refunds r
      where r.payment_id = p.id and r.status <> 'failed'), 0)), 0)::int
  from public.payments p where p.appointment_id = p_appointment and p.status = 'paid'
$$;

create function app.next_receipt(p_clinic uuid) returns int
language sql security definer set search_path = '' as $$
  update public.clinics set last_receipt_no = last_receipt_no + 1
  where id = p_clinic returning last_receipt_no
$$;

create function app.payment_notice(p_kind text, p_payment uuid, p_key text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notices (clinic_id, contact_id, kind, payment_id, dedupe_key)
  select x.clinic_id, pt.contact_id, p_kind, x.id, p_key
  from public.payments x
  join public.appointments a on a.id = x.appointment_id
  join public.patients pt on pt.id = a.patient_id
  where x.id = p_payment
  on conflict (dedupe_key) do nothing
$$;

/** The appointment, after checking the caller works the desk at its branch. */
create function app.desk_appointment(p_appointment uuid) returns public.appointments
language plpgsql security definer set search_path = '' as $$
declare v public.appointments;
begin
  select * into v from public.appointments where id = p_appointment for update;
  if not found or not app.works_desk(v.clinic_id, v.branch_id) then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v.clinic_id);
  if v.status not in ('booked', 'checked_in', 'with_doctor', 'completed') then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  return v;
end $$;

-- Desk -----------------------------------------------------------------------

create function public.record_desk_payment(p_appointment uuid, p_method text, p_amount int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.appointments := app.desk_appointment(p_appointment); v_id uuid;
begin
  if p_method not in ('cash', 'upi', 'card') then raise exception 'BAD_AMOUNT'; end if;
  if p_amount < 1 or p_amount > v.fee_paise - app.paid_paise(v.id) then
    raise exception 'BAD_AMOUNT';
  end if;
  -- A link still out could be paid as well.
  update public.payments set status = 'cancelled' where appointment_id = v.id and status = 'created';
  insert into public.payments
    (clinic_id, appointment_id, method, amount_paise, status, receipt_no, created_by, paid_at)
  values (v.clinic_id, v.id, p_method, p_amount, 'paid', app.next_receipt(v.clinic_id), auth.uid(), now())
  returning id into v_id;
  perform app.payment_notice('receipt', v_id, 'receipt:' || v_id);
  perform app.audit(auth.uid(), v.clinic_id, 'payment.desk', 'payment', v_id::text,
    jsonb_build_object('method', p_method, 'amount_paise', p_amount));
  return v_id;
end $$;

/** A link for what is still due. The job runner creates it at Razorpay and sends it. */
create function public.request_payment_link(p_appointment uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.appointments := app.desk_appointment(p_appointment);
  v_due int := v.fee_paise - app.paid_paise(v.id);
  v_open public.payments;
  v_id uuid;
begin
  if not exists (select 1 from public.razorpay_accounts where clinic_id = v.clinic_id) then
    raise exception 'NO_RAZORPAY';
  end if;
  -- Razorpay's smallest charge is one rupee.
  if v_due < 100 then raise exception 'NOTHING_DUE'; end if;
  select * into v_open from public.payments
  where appointment_id = v.id and status = 'created' order by created_at desc limit 1;
  if found then
    if v_open.link_url is not null then
      perform app.payment_notice('paylink', v_open.id,
        'paylink:' || v_open.id || ':' || floor(extract(epoch from now()) / 60));
    end if;
    return v_open.id;
  end if;
  insert into public.payments (clinic_id, appointment_id, method, amount_paise, created_by)
  values (v.clinic_id, v.id, 'online', v_due, auth.uid()) returning id into v_id;
  perform app.audit(auth.uid(), v.clinic_id, 'payment.link', 'payment', v_id::text,
    jsonb_build_object('amount_paise', v_due));
  return v_id;
end $$;

/** Cash refunds are recorded; online ones are sent to Razorpay by the job runner. */
create function public.request_refund(p_payment uuid, p_amount int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v public.payments; v_left int; v_id uuid;
begin
  select * into v from public.payments where id = p_payment for update;
  if not found or not exists (
    select 1 from public.memberships
    where clinic_id = v.clinic_id and user_id = auth.uid() and active
      and (role = 'owner' or (role = 'receptionist' and can_refund))
  ) then raise exception 'FORBIDDEN'; end if;
  if (select status from public.clinics where id = v.clinic_id) <> 'active' then
    raise exception 'CLINIC_SUSPENDED';
  end if;
  v_left := v.amount_paise - coalesce((select sum(amount_paise) from public.refunds
    where payment_id = v.id and status <> 'failed'), 0);
  if v.status <> 'paid' or p_amount < 1 or p_amount > v_left then raise exception 'BAD_AMOUNT'; end if;
  insert into public.refunds (clinic_id, payment_id, amount_paise, status, requested_by)
  values (v.clinic_id, v.id, p_amount,
    case when v.method = 'online' then 'pending' else 'processed' end, auth.uid())
  returning id into v_id;
  update public.payments set attention = null where id = v.id;
  perform app.audit(auth.uid(), v.clinic_id, 'payment.refund', 'payment', v.id::text,
    jsonb_build_object('amount_paise', p_amount));
  return v_id;
end $$;

create function public.resolve_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  select clinic_id into v_clinic from public.payments where id = p_payment;
  if not found then raise exception 'FORBIDDEN'; end if;
  perform app.assert_desk(v_clinic);
  update public.payments set attention = null where id = p_payment;
  perform app.audit(auth.uid(), v_clinic, 'payment.resolve', 'payment', p_payment::text);
end $$;

create function public.save_pay_mode(p_clinic uuid, p_mode text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_owner(p_clinic);
  update public.clinics set pay_mode = p_mode where id = p_clinic;
  perform app.audit(auth.uid(), p_clinic, 'settings.pay_mode', 'clinic', p_clinic::text,
    jsonb_build_object('pay_mode', p_mode));
end $$;

-- Server only ----------------------------------------------------------------

/**
 * The open payment for a chat booking, made if there is none. A held place is
 * kept for 16 minutes: Razorpay links cannot live less than 15.
 */
create function public.start_payment(p_appointment uuid, p_contact uuid) returns public.payments
language plpgsql security definer set search_path = '' as $$
declare v public.appointments; v_pay public.payments; v_due int;
begin
  select a.* into v from public.appointments a
  join public.patients p on p.id = a.patient_id and p.contact_id = p_contact
  where a.id = p_appointment for update of a;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v.status = 'held' then
    if v.hold_expires_at <= now() then raise exception 'HOLD_EXPIRED'; end if;
    update public.appointments set hold_expires_at = now() + interval '16 minutes' where id = v.id;
  elsif v.status <> 'booked' then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  select * into v_pay from public.payments
  where appointment_id = v.id and status = 'created' order by created_at desc limit 1;
  if found then return v_pay; end if;
  v_due := v.fee_paise - app.paid_paise(v.id);
  if v_due < 100 then raise exception 'NOTHING_DUE'; end if;
  insert into public.payments (clinic_id, appointment_id, method, amount_paise, chat)
  values (v.clinic_id, v.id, 'online', v_due, true) returning * into v_pay;
  return v_pay;
end $$;

/** Razorpay says a link was paid. Safe to repeat. */
create function public.apply_payment(p_clinic uuid, p_payment uuid, p_rzp_payment text, p_amount int)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_pay public.payments; v public.appointments; v_attention text; v_book boolean := false;
begin
  select * into v_pay from public.payments where id = p_payment and clinic_id = p_clinic;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into v from public.appointments where id = v_pay.appointment_id;
  -- Same order as booking: doctor first, then rows.
  perform pg_advisory_xact_lock(hashtextextended(v.doctor_id::text, 0));
  select * into v_pay from public.payments where id = p_payment for update;
  if v_pay.status = 'paid' then return; end if;
  select * into v from public.appointments where id = v_pay.appointment_id for update;

  if v.status = 'held' then
    v_book := true;
  elsif v.status = 'expired' then
    update public.appointments set status = 'expired', hold_expires_at = null
    where doctor_id = v.doctor_id and status = 'held' and hold_expires_at <= now();
    if v.start_at <= now() or (v.mode = 'token' and (
      select count(*) from public.appointments a
      where a.queue_session_id = v.queue_session_id
        and a.status not in ('cancelled', 'expired', 'rescheduled')
    ) >= (select q.max_tokens from public.queue_sessions q where q.id = v.queue_session_id))
    then v_attention := 'slot_gone';
    else v_book := true;
    end if;
  elsif v.status = 'cancelled' then
    v_attention := 'refund_due';
  elsif app.paid_paise(v.id) >= v.fee_paise then
    v_attention := 'paid_twice';
  end if;

  if v_book then
    begin
      update public.appointments set status = 'booked', hold_expires_at = null where id = v.id;
    exception when exclusion_violation then
      v_attention := 'slot_gone';
      v_book := false;
    end;
  end if;
  if p_amount <> v_pay.amount_paise then v_attention := 'amount_mismatch'; end if;

  update public.payments
  set status = 'paid', razorpay_payment_id = p_rzp_payment, amount_paise = p_amount,
    receipt_no = app.next_receipt(p_clinic), paid_at = now(), attention = v_attention
  where id = p_payment;
  if v_book then
    perform app.add_notice('confirmation', v, 'confirmation:' || v.id);
  end if;
  perform app.payment_notice('receipt', p_payment, 'receipt:' || p_payment);
end $$;

/** A refund's outcome, including one made in Razorpay's own dashboard. */
create function public.apply_refund(
  p_clinic uuid, p_rzp_payment text, p_rzp_refund text, p_amount int, p_status text
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pay uuid;
begin
  select id into v_pay from public.payments
  where clinic_id = p_clinic and razorpay_payment_id = p_rzp_payment for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.refunds set status = p_status where razorpay_refund_id = p_rzp_refund and payment_id = v_pay;
  if found then return; end if;
  -- The webhook can beat our own reply from Razorpay.
  update public.refunds set status = p_status, razorpay_refund_id = p_rzp_refund
  where id = (select id from public.refunds
    where payment_id = v_pay and status = 'pending' and razorpay_refund_id is null
      and amount_paise = p_amount order by created_at limit 1);
  if found then return; end if;
  insert into public.refunds (clinic_id, payment_id, amount_paise, status, razorpay_refund_id)
  values (p_clinic, v_pay, p_amount, p_status, p_rzp_refund);
end $$;

/** Links to create (asked for at the desk) or to close (no longer wanted). */
create function public.claim_payment_work(p_limit int) returns setof public.payments
language sql security definer set search_path = '' as $$
  update public.payments p
  set locked_until = now() + interval '2 minutes', attempts = p.attempts + 1
  where p.id in (
    select q.id from public.payments q
    where q.method = 'online' and q.locked_until <= now() and q.attempts < 6
      and ((q.status = 'created' and q.razorpay_link_id is null and not q.chat)
        or (q.status = 'cancelled' and q.razorpay_link_id is not null and not q.link_closed))
    order by q.created_at limit p_limit
    for update skip locked
  )
  returning p.*
$$;

create function public.claim_refunds(p_limit int) returns setof public.refunds
language sql security definer set search_path = '' as $$
  update public.refunds r
  set locked_until = now() + interval '2 minutes', attempts = r.attempts + 1
  where r.id in (
    select q.id from public.refunds q
    where q.status = 'pending' and q.razorpay_refund_id is null
      and q.locked_until <= now() and q.attempts < 6
    order by q.created_at limit p_limit
    for update skip locked
  )
  returning r.*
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
     and not exists (
       select 1 from public.payments where method = 'online' and locked_until <= now() and attempts < 6
         and ((status = 'created' and razorpay_link_id is null and not chat)
           or (status = 'cancelled' and razorpay_link_id is not null and not link_closed)))
     and not exists (
       select 1 from public.refunds where status = 'pending' and razorpay_refund_id is null
         and locked_until <= now() and attempts < 6)
  then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'jobs_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/api/jobs/drain',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 5000);
end $$;

-- Grants ---------------------------------------------------------------------

revoke all on function
  app.appointment_payments(), app.paid_paise(uuid), app.next_receipt(uuid),
  app.payment_notice(text, uuid, text), app.desk_appointment(uuid)
  from public;

revoke all on function
  public.record_desk_payment(uuid, text, int), public.request_payment_link(uuid),
  public.request_refund(uuid, int), public.resolve_payment(uuid), public.save_pay_mode(uuid, text),
  public.start_payment(uuid, uuid), public.apply_payment(uuid, uuid, text, int),
  public.apply_refund(uuid, text, text, int, text), public.claim_payment_work(int),
  public.claim_refunds(int)
  from public, anon, authenticated, service_role;
grant execute on function
  public.record_desk_payment(uuid, text, int), public.request_payment_link(uuid),
  public.request_refund(uuid, int), public.resolve_payment(uuid), public.save_pay_mode(uuid, text)
  to authenticated;
grant execute on function
  public.start_payment(uuid, uuid), public.apply_payment(uuid, uuid, text, int),
  public.apply_refund(uuid, text, text, int, text), public.claim_payment_work(int),
  public.claim_refunds(int)
  to service_role;

/** Tells the patient about a link the desk asked for, once it exists. */
create function public.queue_paylink(p_payment uuid) returns void
language sql security definer set search_path = '' as $$
  select app.payment_notice('paylink', p_payment, 'paylink:' || p_payment)
$$;
revoke all on function public.queue_paylink(uuid) from public, anon, authenticated, service_role;
grant execute on function public.queue_paylink(uuid) to service_role;

/** Both halves of a clinic's keys, and who saved them, in one step. */
create function public.save_razorpay_keys(
  p_clinic uuid, p_actor uuid, p_key_id text, p_mode text, p_ciphertext text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.razorpay_accounts (clinic_id, key_id, mode) values (p_clinic, p_key_id, p_mode)
  on conflict (clinic_id) do update set key_id = p_key_id, mode = p_mode, connected_at = now();
  insert into public.razorpay_secrets (clinic_id, ciphertext) values (p_clinic, p_ciphertext)
  on conflict (clinic_id) do update set ciphertext = p_ciphertext;
  perform app.audit(p_actor, p_clinic, 'razorpay.keys', 'razorpay_account', p_key_id);
end $$;
revoke all on function public.save_razorpay_keys(uuid, uuid, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.save_razorpay_keys(uuid, uuid, text, text, text) to service_role;
