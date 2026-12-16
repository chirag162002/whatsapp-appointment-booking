-- Clinic reports, and the platform's plans, invoices, usage and health.
-- Platform functions return counts and statuses only, never patient data.

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  price_paise int not null check (price_paise >= 0),
  period text not null check (period in ('monthly', 'yearly')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  clinic_id uuid primary key references public.clinics (id),
  plan_id uuid not null references public.plans (id),
  started_on date not null default (now() at time zone 'Asia/Kolkata')::date
);

-- A record of what a clinic owes us, marked paid by hand. Not a GST tax invoice.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  clinic_id uuid not null references public.clinics (id),
  amount_paise int not null check (amount_paise > 0),
  period_start date not null,
  period_end date not null,
  due_on date not null,
  status text not null default 'open' check (status in ('open', 'paid', 'void')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create unique index invoices_once_idx on public.invoices (clinic_id, period_start)
  where status <> 'void';

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.invoices enable row level security;

create policy plans_read on public.plans for select to authenticated
  using (app.is_platform_admin());
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (app.is_platform_admin());
create policy invoices_read on public.invoices for select to authenticated
  using (app.is_platform_admin());

revoke all on public.plans, public.subscriptions, public.invoices from anon, authenticated, service_role;
grant select on public.plans, public.subscriptions, public.invoices to authenticated;

create function app.assert_platform() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then raise exception 'FORBIDDEN'; end if;
end $$;

create function public.save_plan(p_name text, p_price int, p_period text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform();
  insert into public.plans (name, price_paise, period) values (trim(p_name), p_price, p_period)
  on conflict (name) do update set price_paise = p_price, period = p_period, active = true;
  perform app.audit(auth.uid(), null, 'clinic.plan', 'plan', trim(p_name),
    jsonb_build_object('price_paise', p_price, 'period', p_period));
end $$;

create function public.set_subscription(p_clinic uuid, p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform();
  insert into public.subscriptions (clinic_id, plan_id) values (p_clinic, p_plan)
  on conflict (clinic_id) do update set plan_id = p_plan;
  perform app.audit(auth.uid(), p_clinic, 'clinic.subscription', 'plan', p_plan::text);
end $$;

create function public.create_invoice(
  p_clinic uuid, p_amount int, p_start date, p_end date, p_due date
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.assert_platform();
  insert into public.invoices (clinic_id, amount_paise, period_start, period_end, due_on)
  values (p_clinic, p_amount, p_start, p_end, p_due) returning id into v_id;
  perform app.audit(auth.uid(), p_clinic, 'clinic.invoice', 'invoice', v_id::text,
    jsonb_build_object('amount_paise', p_amount));
exception when unique_violation then
  raise exception 'ALREADY_INVOICED';
end $$;

/** An open invoice is paid or withdrawn; neither is undone. */
create function public.close_invoice(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  perform app.assert_platform();
  if p_status not in ('paid', 'void') then raise exception 'BAD_STATUS_CHANGE'; end if;
  update public.invoices
  set status = p_status, paid_at = case when p_status = 'paid' then now() end
  where id = p_id and status = 'open' returning clinic_id into v_clinic;
  if not found then raise exception 'BAD_STATUS_CHANGE'; end if;
  perform app.audit(auth.uid(), v_clinic, 'clinic.invoice_' || p_status, 'invoice', p_id::text);
end $$;

create function public.platform_clinics()
returns table (id uuid, name text, status text, plan text, last_activity timestamptz, overdue int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_platform();
  return query
  select c.id, c.name, c.status::text, p.name,
    greatest(
      (select max(m.created_at) from public.messages m where m.clinic_id = c.id),
      (select max(a.created_at) from public.appointments a where a.clinic_id = c.id)),
    (select count(*)::int from public.invoices i where i.clinic_id = c.id and i.status = 'open'
       and i.due_on < (now() at time zone 'Asia/Kolkata')::date)
  from public.clinics c
  left join public.subscriptions s on s.clinic_id = c.id
  left join public.plans p on p.id = s.plan_id
  order by c.created_at desc;
end $$;

/** Messages that left us in one month in India, per clinic and Meta's price category. */
create function public.platform_usage(p_month date)
returns table (clinic_id uuid, clinic_name text, category text, messages int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := date_trunc('month', p_month)::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (date_trunc('month', p_month) + interval '1 month') at time zone 'Asia/Kolkata';
begin
  perform app.assert_platform();
  return query
  select c.id, c.name, x.category, count(*)::int
  from (
    select m.clinic_id,
      case when m.payload ->> 'type' <> 'template' then 'service'
        else lower(coalesce((select t.category from public.templates t
          where t.clinic_id = m.clinic_id and t.name = m.payload -> 'template' ->> 'name'
            and t.language = m.payload -> 'template' -> 'language' ->> 'code'), 'utility'))
      end as category
    from public.messages m
    where m.direction = 'out' and m.status in ('sent', 'delivered', 'read')
      and m.created_at >= v_from and m.created_at < v_to
  ) x
  join public.clinics c on c.id = x.clinic_id
  group by c.id, c.name, x.category
  order by c.name, x.category;
end $$;

/** One clinic's WhatsApp connection, without its token. */
create function public.platform_connection(p_clinic uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_platform();
  return jsonb_build_object(
    'account', (select jsonb_build_object('phone', display_phone, 'status', status, 'note', status_note)
      from public.whatsapp_accounts where clinic_id = p_clinic),
    'templates', coalesce((select jsonb_agg(jsonb_build_object(
        'name', name, 'language', language, 'status', status) order by name, language)
      from public.templates where clinic_id = p_clinic), '[]'::jsonb));
end $$;

create function public.platform_health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_platform();
  return jsonb_build_object(
    'oldest_seconds', (select oldest_seconds from public.queue_health()),
    'waiting', jsonb_build_object(
      'Incoming events', (select count(*) from public.webhook_events where processed_at is null),
      'Messages to send', (select count(*) from public.messages where status = 'queued'),
      'Alerts and reminders',
        (select count(*) from public.notices where done_at is null and attempts < 6),
      'Refunds', (select count(*) from public.refunds where status = 'pending')),
    'sent_day', (select count(*) from public.messages
      where direction = 'out' and created_at > now() - interval '1 day'),
    'failed_day', (select count(*) from public.messages
      where direction = 'out' and status in ('failed', 'unknown')
        and created_at > now() - interval '1 day'),
    'problem_accounts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'note', w.status_note) order by c.name)
      from public.whatsapp_accounts w join public.clinics c on c.id = w.clinic_id
      where w.status = 'problem'), '[]'::jsonb),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object(
        'name', j.jobname, 'at', r.start_time, 'status', r.status) order by j.jobname)
      from cron.job j
      left join lateral (select d.start_time, d.status from cron.job_run_details d
        where d.jobid = j.jobid order by d.start_time desc limit 1) r on true), '[]'::jsonb));
end $$;

-- Reports ---------------------------------------------------------------------

/**
 * One clinic's numbers between two days in India. Bookings are counted by the
 * day of the visit, money by the day it moved. Amounts are paise.
 */
create function public.clinic_report(
  p_clinic uuid, p_from date, p_to date, p_branch uuid default null, p_doctor uuid default null
) returns table (section text, label text, value bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  if not app.is_member(p_clinic, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  return query
  with visits as (
    select a.status::text as status, a.source::text as source, a.doctor_id,
      to_char(a.start_at at time zone 'Asia/Kolkata', 'HH24') as hour
    from public.appointments a
    where a.clinic_id = p_clinic and a.start_at >= v_from and a.start_at < v_to
      and a.status not in ('held', 'expired', 'rescheduled')
      and (p_branch is null or a.branch_id = p_branch)
      and (p_doctor is null or a.doctor_id = p_doctor)
  ),
  taken as (
    select p.id, p.method, p.amount_paise, p.paid_at
    from public.payments p
    join public.appointments a on a.id = p.appointment_id
    where p.clinic_id = p_clinic and p.status = 'paid'
      and (p_branch is null or a.branch_id = p_branch)
      and (p_doctor is null or a.doctor_id = p_doctor)
  )
  select 'total', 'bookings', count(*) from visits
  union all select 'total', 'completed', count(*) from visits where status = 'completed'
  union all select 'total', 'cancelled', count(*) from visits where status = 'cancelled'
  union all select 'total', 'no_show', count(*) from visits where status = 'no_show'
  union all select 'money', 'received', coalesce(sum(t.amount_paise), 0)
    from taken t where t.paid_at >= v_from and t.paid_at < v_to
  union all select 'money', 'refunded', coalesce(sum(r.amount_paise), 0)
    from public.refunds r join taken t on t.id = r.payment_id
    where r.status <> 'failed' and r.created_at >= v_from and r.created_at < v_to
  union all select 'method', t.method, sum(t.amount_paise)
    from taken t where t.paid_at >= v_from and t.paid_at < v_to group by t.method
  union all select 'source', v.source, count(*) from visits v group by v.source
  union all select 'hour', v.hour, count(*) from visits v where v.status <> 'cancelled' group by v.hour
  union all select 'doctor', d.display_name, count(*)
    from visits v join public.doctors d on d.id = v.doctor_id group by d.id, d.display_name;
end $$;

revoke all on function app.assert_platform() from public;
revoke all on function
  public.save_plan(text, int, text), public.set_subscription(uuid, uuid),
  public.create_invoice(uuid, int, date, date, date), public.close_invoice(uuid, text),
  public.platform_clinics(), public.platform_usage(date), public.platform_connection(uuid),
  public.platform_health(), public.clinic_report(uuid, date, date, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.save_plan(text, int, text), public.set_subscription(uuid, uuid),
  public.create_invoice(uuid, int, date, date, date), public.close_invoice(uuid, text),
  public.platform_clinics(), public.platform_usage(date), public.platform_connection(uuid),
  public.platform_health(), public.clinic_report(uuid, date, date, uuid, uuid)
  to authenticated;
