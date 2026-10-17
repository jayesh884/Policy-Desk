-- Audit logs are kept for 15 days. A daily pg_cron job deletes older entries; the app
-- also calls the purge when the Audit Logs page opens (covers projects without pg_cron).
create or replace function public.purge_old_audit_logs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.audit_logs where created_at < now() - interval '15 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_old_audit_logs() from public, anon, authenticated;
grant execute on function public.purge_old_audit_logs() to service_role;

create extension if not exists pg_cron;

-- 02:00 IST every day (20:30 UTC).
select cron.unschedule(jobid) from cron.job where jobname = 'purge-old-audit-logs';
select cron.schedule('purge-old-audit-logs', '30 20 * * *', $$select public.purge_old_audit_logs()$$);
