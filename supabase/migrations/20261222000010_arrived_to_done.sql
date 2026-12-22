-- A small clinic marks a patient Arrived, then Done, with no "with doctor" step.
create or replace function app.check_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Set only inside undo_appointment_status, which decides what may be undone.
  if coalesce(current_setting('app.undo', true), '') = 'on' then return new; end if;
  if new.status <> old.status and not (
       (old.status = 'held' and new.status in ('booked', 'expired', 'cancelled'))
    or (old.status = 'expired' and new.status = 'booked')
    or (old.status = 'booked' and new.status in ('checked_in', 'cancelled', 'rescheduled', 'no_show'))
    or (old.status = 'checked_in' and new.status in ('with_doctor', 'completed', 'cancelled', 'no_show'))
    or (old.status = 'with_doctor' and new.status = 'completed')
    or (old.status = 'no_show' and new.status = 'checked_in')
  ) then
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  return new;
end $$;
