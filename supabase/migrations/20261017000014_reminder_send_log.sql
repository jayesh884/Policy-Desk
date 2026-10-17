-- Keep every send time so the agent can see "1st reminder done 14 Oct, 2nd done 20 Oct".
alter table public.premium_reminders
  add column if not exists sent_log timestamptz[] not null default '{}';

update public.premium_reminders set sent_log = array[sent_at] where cardinality(sent_log) = 0;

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
  insert into public.premium_reminders (policy_id, fup, sent_by, sent_log)
  values (p_policy_id, p_fup, auth.uid(), array[now()])
  on conflict (policy_id, fup)
  do update set sent_count = public.premium_reminders.sent_count + 1,
                sent_at = now(),
                sent_by = auth.uid(),
                sent_log = public.premium_reminders.sent_log || now()
  returning sent_at into v_at;
  return v_at;
end;
$$;
