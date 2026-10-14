-- Stamp decisions with the database clock (same clock as policy_update_history),
-- so the customer's timeline orders rejections and approvals correctly.
create or replace function public.fup_request_stamp_decision()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and new.status <> 'PENDING' then
    new.decided_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists fup_requests_decided_at on public.fup_update_requests;
create trigger fup_requests_decided_at before update on public.fup_update_requests
  for each row execute function public.fup_request_stamp_decision();