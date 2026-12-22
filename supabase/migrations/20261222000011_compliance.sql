-- Selling to a clinic: less patient text kept, and a named privacy contact.

-- Patients may type health details although asked not to. Once a message has
-- been acted on, only the fact that it arrived is kept.
create function app.forget_message_text() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.processed_at is not null and new.payload ->> 'type' = 'message' then
    new.payload := jsonb_build_object('type', 'message');
  end if;
  return new;
end $$;
create trigger forget_message_text before update on public.webhook_events
  for each row execute function app.forget_message_text();

-- The person patients write to about their data (DPDP rule 9).
alter table public.clinics add column privacy_contact text not null default ''
  check (char_length(privacy_contact) <= 200);

create function public.set_privacy_contact(p_clinic uuid, p_contact text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_member(p_clinic, array['owner']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  update public.clinics set privacy_contact = trim(p_contact) where id = p_clinic;
  perform app.audit(auth.uid(), p_clinic, 'privacy.contact', 'clinic', p_clinic::text);
end $$;
revoke all on function public.set_privacy_contact(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_privacy_contact(uuid, text) to authenticated;

drop function public.public_clinic(text);
create function public.public_clinic(p_slug text)
returns table (name text, phone text, address text, privacy_contact text)
language sql stable security definer set search_path = '' as $$
  select c.name, coalesce(b.phone, ''), coalesce(b.address, ''), c.privacy_contact
  from public.clinics c
  left join lateral (
    select phone, address from public.branches
    where clinic_id = c.id and active and phone <> '' order by name limit 1
  ) b on true
  where c.slug = p_slug
$$;
revoke all on function public.public_clinic(text) from public;
grant execute on function public.public_clinic(text) to anon, authenticated, service_role;
