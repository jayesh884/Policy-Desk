-- Performance: evaluate is_admin() / auth.uid() once per statement (initplan)
-- instead of once per row. Same rules, recommended Supabase RLS pattern.

drop policy if exists admin_users_self_read on public.admin_users;
drop policy if exists admin_users_self_update on public.admin_users;
create policy admin_users_self_read on public.admin_users
  for select to authenticated using (user_id = (select auth.uid()));
create policy admin_users_self_update on public.admin_users
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['agency_codes', 'customers', 'policies', 'import_batches', 'import_staging_records'] loop
    execute format('drop policy if exists %I on public.%I', case t
      when 'agency_codes' then 'agency_codes_admin'
      when 'customers' then 'customers_admin'
      when 'policies' then 'policies_admin'
      when 'import_batches' then 'import_batches_admin'
      else 'staging_admin' end, t);
  end loop;
end $$;

create policy agency_codes_admin on public.agency_codes
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy customers_admin on public.customers
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy policies_admin on public.policies
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy import_batches_admin on public.import_batches
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy staging_admin on public.import_staging_records
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists premium_due_entries_admin_read on public.premium_due_entries;
create policy premium_due_entries_admin_read on public.premium_due_entries
  for select to authenticated using ((select public.is_admin()));

drop policy if exists commission_entries_admin_read on public.commission_entries;
create policy commission_entries_admin_read on public.commission_entries
  for select to authenticated using ((select public.is_admin()));

drop policy if exists history_admin_read on public.policy_update_history;
drop policy if exists history_admin_insert on public.policy_update_history;
create policy history_admin_read on public.policy_update_history
  for select to authenticated using ((select public.is_admin()));
create policy history_admin_insert on public.policy_update_history
  for insert to authenticated with check ((select public.is_admin()) and updated_by = (select auth.uid()));

drop policy if exists audit_admin_read on public.audit_logs;
drop policy if exists audit_admin_insert on public.audit_logs;
create policy audit_admin_read on public.audit_logs
  for select to authenticated using ((select public.is_admin()));
create policy audit_admin_insert on public.audit_logs
  for insert to authenticated with check ((select public.is_admin()) and actor_type = 'ADMIN' and actor_id = (select auth.uid()));

drop policy if exists imports_bucket_admin_read on storage.objects;
drop policy if exists imports_bucket_admin_insert on storage.objects;
create policy imports_bucket_admin_read on storage.objects
  for select to authenticated using (bucket_id = 'imports' and (select public.is_admin()));
create policy imports_bucket_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'imports' and (select public.is_admin()));

-- Speeds up the policy_update_history -> policies embed and per-policy history lookups.
create index if not exists policy_history_updated_idx on public.policy_update_history (updated_at desc);
