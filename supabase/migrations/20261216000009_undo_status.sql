-- "Undo" for one-click status changes on the dashboard.

create or replace function app.check_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Set only inside undo_appointment_status, which decides what may be undone.
  if coalesce(current_setting('app.undo', true), '') = 'on' then return new; end if;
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

/**
 * Takes back the caller's own last status change, within a minute of making it.
 * Cancelling cannot be undone: the patient has already been told.
 */
create function public.undo_appointment_status(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.appointments; v_last public.appointment_events;
begin
  select * into v from public.appointments where id = p_id;
  if not found or not (app.works_desk(v.clinic_id, v.branch_id) or app.is_own_doctor(v.doctor_id)) then
    raise exception 'FORBIDDEN';
  end if;
  if (select status from public.clinics where id = v.clinic_id) <> 'active' then
    raise exception 'CLINIC_SUSPENDED';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v.doctor_id::text, 0));
  select * into v from public.appointments where id = p_id for update;
  select * into v_last from public.appointment_events
  where appointment_id = p_id order by id desc limit 1;

  if v_last.actor_id is distinct from auth.uid()
     or v_last.at < now() - interval '1 minute'
     or v_last.to_status <> v.status
     or v_last.to_status not in ('checked_in', 'with_doctor', 'completed', 'no_show')
     or v_last.from_status not in ('booked', 'checked_in', 'with_doctor', 'no_show') then
    raise exception 'CANNOT_UNDO';
  end if;

  perform set_config('app.undo', 'on', true);
  update public.appointments set status = v_last.from_status where id = p_id;
  perform set_config('app.undo', '', true);
end $$;

revoke all on function public.undo_appointment_status(uuid) from public, anon, authenticated, service_role;
grant execute on function public.undo_appointment_status(uuid) to authenticated;
