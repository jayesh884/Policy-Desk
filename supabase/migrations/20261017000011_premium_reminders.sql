-- WhatsApp premium reminders sent by the agent (one row per policy per F.U.P. month).
-- Once the F.U.P. moves forward the old row no longer matches, so the policy shows as "not sent" again.
create table public.premium_reminders (
  id          uuid primary key default gen_random_uuid(),
  policy_id   uuid not null references public.policies (id) on delete cascade,
  fup         date not null,
  sent_count  integer not null default 1,
  sent_by     uuid references auth.users (id) on delete set null,
  sent_at     timestamptz not null default now(),
  unique (policy_id, fup)
);

create index premium_reminders_sent_idx on public.premium_reminders (sent_at desc);

alter table public.premium_reminders enable row level security;
create policy premium_reminders_admin on public.premium_reminders
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Records a send (or a re-send) with the DB clock.
create or replace function public.mark_reminder_sent(p_policy_id uuid, p_fup date)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at timestamptz;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  insert into public.premium_reminders (policy_id, fup, sent_by)
  values (p_policy_id, p_fup, auth.uid())
  on conflict (policy_id, fup)
  do update set sent_count = public.premium_reminders.sent_count + 1, sent_at = now(), sent_by = auth.uid()
  returning sent_at into v_at;
  return v_at;
end;
$$;

grant execute on function public.mark_reminder_sent(uuid, date) to authenticated;
