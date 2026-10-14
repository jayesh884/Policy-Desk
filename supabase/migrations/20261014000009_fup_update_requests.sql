-- Customers report a paid premium from the portal; the agent approves (F.U.P. moves
-- forward with history) or rejects. Customers never change policy data directly.
create table public.fup_update_requests (
  id            uuid primary key default gen_random_uuid(),
  policy_id     uuid not null references public.policies (id) on delete cascade,
  customer_id   uuid not null references public.customers (id) on delete cascade,
  from_fup      date not null,
  to_fup        date not null,
  payment_date  date,
  note          text check (note is null or length(note) <= 300),
  status        text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  decided_by    uuid references auth.users (id) on delete set null,
  decided_at    timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 300),
  created_at    timestamptz not null default now(),
  check (to_fup > from_fup)
);

-- At most one open request per policy.
create unique index fup_requests_one_pending on public.fup_update_requests (policy_id) where status = 'PENDING';
create index fup_requests_status_idx on public.fup_update_requests (status, created_at desc);
create index fup_requests_customer_idx on public.fup_update_requests (customer_id, created_at desc);

alter table public.fup_update_requests enable row level security;
-- Agents read and decide; customers write only through server code (service role) scoped to their session.
create policy fup_requests_admin on public.fup_update_requests
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
