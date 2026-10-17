-- Extra policy details from the agent app (LIC data): maturity amount, last premium date,
-- nominee, revival amount / late fee, and the survival-benefit (SB) schedule.
alter table public.policies
  add column if not exists maturity_amount   numeric(14, 2),
  add column if not exists last_premium_date date,
  add column if not exists nominee_name      text check (nominee_name is null or length(nominee_name) <= 150),
  add column if not exists nominee_relation  text check (nominee_relation is null or length(nominee_relation) <= 60),
  add column if not exists nominee_age       integer check (nominee_age is null or nominee_age between 0 and 120),
  add column if not exists revival_amount    numeric(14, 2),
  add column if not exists revival_late_fee  numeric(14, 2),
  add column if not exists late_fee_upto     date,
  add column if not exists details_synced_at timestamptz;

create index if not exists policies_maturity_idx on public.policies (maturity_date);

-- One row per survival-benefit installment ("1st SB On 01/07/2045 : 48000").
create table if not exists public.survival_benefits (
  id             uuid primary key default gen_random_uuid(),
  policy_id      uuid not null references public.policies (id) on delete cascade,
  installment_no integer not null check (installment_no > 0),
  due_date       date not null,
  amount         numeric(14, 2) not null check (amount >= 0),
  source         text,
  created_at     timestamptz not null default now(),
  unique (policy_id, installment_no)
);

create index if not exists survival_benefits_due_idx on public.survival_benefits (due_date);

alter table public.survival_benefits enable row level security;
drop policy if exists survival_benefits_admin on public.survival_benefits;
create policy survival_benefits_admin on public.survival_benefits
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
