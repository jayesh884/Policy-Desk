-- Maturity / bonus / surrender / loan values the agent records per policy.
-- Every update is a new row (fixed "as on" date), so the history stays; the latest row is current.
-- The show_* switches decide what the customer sees on the portal and in their own statement;
-- the agent always sees everything. Loan interest is the amount accrued up to the as-on date.
alter table public.policies
  add column if not exists show_maturity  boolean not null default false,
  add column if not exists show_bonus     boolean not null default false,
  add column if not exists show_surrender boolean not null default false,
  add column if not exists show_loan      boolean not null default false,
  add column if not exists loan_closed_on date;

create table if not exists public.policy_value_entries (
  id              uuid primary key default gen_random_uuid(),
  policy_id       uuid not null references public.policies (id) on delete cascade,
  kind            text not null check (kind in ('MATURITY', 'BONUS', 'SURRENDER', 'LOAN')),
  amount          numeric(14, 2) not null check (amount >= 0),
  interest_amount numeric(14, 2) check (interest_amount is null or interest_amount >= 0),
  loan_date       date,
  as_on           date not null,
  note            text check (note is null or length(note) <= 300),
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz,
  check (kind = 'LOAN' or (interest_amount is null and loan_date is null))
);

create index if not exists policy_value_entries_policy_idx
  on public.policy_value_entries (policy_id, kind, as_on desc, created_at desc);

alter table public.policy_value_entries enable row level security;
drop policy if exists policy_value_entries_admin on public.policy_value_entries;
create policy policy_value_entries_admin on public.policy_value_entries
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
