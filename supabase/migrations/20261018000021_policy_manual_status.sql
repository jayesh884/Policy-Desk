-- Status the agent sets by hand (LIC never reports it in the master / due list):
-- surrendered, first-premium cheque dishonoured, death claim, or closed.
-- A marked policy overrides the computed LIC-rule status and drops out of dues and reminders.
alter table public.policies
  add column if not exists manual_status      text check (manual_status is null or manual_status in
                                                ('SURRENDERED', 'FP_CHEQUE_DISHONOUR', 'DEATH_CLAIM', 'CLOSED')),
  add column if not exists manual_status_note text check (manual_status_note is null or length(manual_status_note) <= 500),
  add column if not exists manual_status_at   timestamptz;

create index if not exists policies_manual_status_idx on public.policies (manual_status) where manual_status is not null;

-- Dashboard counts: premiums of marked or matured policies are no longer due.
create or replace function public.dashboard_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total_customers', (select count(*) from public.customers where is_active),
    'total_policies', (select count(*) from public.policies),
    'unlinked_policies', (select count(*) from public.policies where customer_id is null),
    'overdue_policies', (select count(*) from public.policies
                         where first_unpaid_premium < v_month and manual_status is null
                           and (maturity_date is null or maturity_date > v_today)),
    'due_this_month', (select count(*) from public.policies
                       where first_unpaid_premium = v_month and manual_status is null
                         and (maturity_date is null or maturity_date > v_today)),
    'due_next_month', (select count(*) from public.policies
                       where first_unpaid_premium = (v_month + interval '1 month')::date and manual_status is null
                         and (maturity_date is null or maturity_date > v_today)),
    'fup_updates_30d', (select count(distinct policy_id) from public.policy_update_history
                        where field_name = 'policy.first_unpaid_premium' and updated_at > now() - interval '30 days'),
    'imports_awaiting', (select count(*) from public.import_batches where status = 'STAGED'),
    'unmatched_staged', (select count(*) from public.import_staging_records s
                         join public.import_batches b on b.id = s.batch_id
                         where b.status = 'STAGED' and s.classification in ('UNMATCHED', 'NEW_POLICY')),
    'mode_breakdown', (select coalesce(jsonb_agg(jsonb_build_object('mode', m, 'count', c) order by c desc), '[]'::jsonb)
                       from (select coalesce(payment_mode, 'Unknown') m, count(*) c from public.policies group by 1) t),
    'annualized_premium', (select coalesce(sum(premium_amount * case payment_mode
                              when 'Monthly' then 12 when 'SSS' then 12 when 'Quarterly' then 4
                              when 'Half-Yearly' then 2 when 'Yearly' then 1 else 0 end), 0)
                           from public.policies where manual_status is null),
    'fup_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'count', c) order by m), '[]'::jsonb)
                     from (select first_unpaid_premium m, count(*) c from public.policies
                           where first_unpaid_premium between (v_month - interval '5 months')::date
                                                          and (v_month + interval '6 months')::date
                             and manual_status is null
                           group by 1) t),
    'commission_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
                              'premium', p, 'commission', c) order by m), '[]'::jsonb)
                            from (select reporting_period m, sum(premium) p, sum(commission) c
                                  from public.commission_entries
                                  where reporting_period >= (v_month - interval '11 months')::date
                                  group by 1) t)
  );
end;
$$;
revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;
