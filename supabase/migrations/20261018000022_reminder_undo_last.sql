-- Undo the most recent WhatsApp reminder for a policy's F.U.P. Used when the agent finds the
-- number was wrong (e.g. not on WhatsApp) and corrects it: the send to the old number no
-- longer counts, so "Send on WhatsApp" is available again for the same round.
create or replace function public.undo_last_reminder(p_policy_id uuid, p_fup date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_left integer;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  update public.premium_reminders
     set sent_count = greatest(sent_count - 1, 0),
         sent_log = case when cardinality(sent_log) > 0 then sent_log[1:cardinality(sent_log) - 1] else sent_log end,
         sent_at = coalesce(sent_log[cardinality(sent_log) - 1], sent_at)
   where policy_id = p_policy_id and fup = p_fup
  returning sent_count into v_left;
  if v_left = 0 then
    delete from public.premium_reminders where policy_id = p_policy_id and fup = p_fup;
  end if;
  return coalesce(v_left, 0);
end;
$$;
revoke all on function public.undo_last_reminder(uuid, date) from public, anon;
grant execute on function public.undo_last_reminder(uuid, date) to authenticated;
