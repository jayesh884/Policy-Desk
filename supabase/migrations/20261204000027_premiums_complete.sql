-- A policy whose premium paying term is over (F.U.P. has reached D.O.C. + PPT years) or that is
-- single premium is "Fully paid": no premium is due any more. Until now dues, reminders and the
-- dashboard counts only left out matured and marked policies, so fully paid policies still
-- showed up as due (e.g. F.U.P. 12/2026 on a 2006 policy with a 20-year PPT).
-- premiums_complete mirrors the FULLY_PAID rule in lib/utils/policy-status.ts and is kept
-- current by a trigger, so list queries can filter on it.

alter table public.policies
  add column if not exists premiums_complete boolean not null default false;

create or replace function public.policies_set_premiums_complete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.premiums_complete :=
    coalesce(new.payment_mode = 'Single', false)
    or (new.first_unpaid_premium is not null
        and new.date_of_commencement is not null
        and coalesce(new.premium_paying_term, 0) > 0
        and new.first_unpaid_premium >= (date_trunc('month', new.date_of_commencement::timestamp)
                                         + make_interval(years => new.premium_paying_term))::date);
  return new;
end;
$$;

drop trigger if exists policies_set_premiums_complete on public.policies;
create trigger policies_set_premiums_complete
  before insert or update of first_unpaid_premium, date_of_commencement, premium_paying_term, payment_mode, premiums_complete
  on public.policies
  for each row execute function public.policies_set_premiums_complete();

-- Existing rows (the trigger recomputes the value). Only the new flag changes: the
-- "last updated" trigger is paused for this one statement so no policy's updated_at moves.
-- The whole script runs as one transaction, so the trigger is never left off.
alter table public.policies disable trigger policies_updated_at;
update public.policies set premiums_complete = premiums_complete;
alter table public.policies enable trigger policies_updated_at;

create index if not exists policies_due_idx on public.policies (first_unpaid_premium)
  where manual_status is null and not premiums_complete;

-- Dashboard counts: premiums of fully paid, matured or marked policies are no longer due
-- (rest unchanged from 20261018000021_policy_manual_status.sql).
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
                         where first_unpaid_premium < v_month and manual_status is null and not premiums_complete
                           and (maturity_date is null or maturity_date > v_today)),
    'due_this_month', (select count(*) from public.policies
                       where first_unpaid_premium = v_month and manual_status is null and not premiums_complete
                         and (maturity_date is null or maturity_date > v_today)),
    'due_next_month', (select count(*) from public.policies
                       where first_unpaid_premium = (v_month + interval '1 month')::date and manual_status is null
                         and not premiums_complete
                         and (maturity_date is null or maturity_date > v_today)),
    'fup_updates_30d', (select count(distinct policy_id) from public.policy_update_history
                        where field_name = 'policy.first_unpaid_premium' and updated_at > now() - interval '30 days'),
    'imports_awaiting', (select count(*) from public.import_batches where status = 'STAGED'),
    'unmatched_staged', (select count(*) from public.import_staging_records s
                         join public.import_batches b on b.id = s.batch_id
                         where b.status = 'STAGED' and s.classification in ('UNMATCHED', 'NEW_POLICY')),
    'mode_breakdown', (select coalesce(jsonb_agg(jsonb_build_object('mode', m, 'count', c) order by c desc), '[]'::jsonb)
                       from (select coalesce(payment_mode, 'Unknown') m, count(*) c from public.policies group by 1) t),
    -- Yearly premium still being paid: live policies only.
    'annualized_premium', (select coalesce(sum(premium_amount * case payment_mode
                              when 'Monthly' then 12 when 'SSS' then 12 when 'Quarterly' then 4
                              when 'Half-Yearly' then 2 when 'Yearly' then 1 else 0 end), 0)
                           from public.policies
                           where manual_status is null and not premiums_complete
                             and (maturity_date is null or maturity_date > v_today)),
    'fup_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'count', c) order by m), '[]'::jsonb)
                     from (select first_unpaid_premium m, count(*) c from public.policies
                           where first_unpaid_premium between (v_month - interval '5 months')::date
                                                          and (v_month + interval '6 months')::date
                             and manual_status is null and not premiums_complete
                             and (maturity_date is null or maturity_date > v_today)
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
