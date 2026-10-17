-- Families: each person keeps their own customer profile (name, DOB, portal login);
-- members point at the family head. A head is a customer with family_head_id = null
-- that has members. Merge stays for true duplicates of the same person.
alter table public.customers
  add column if not exists family_head_id uuid references public.customers (id) on delete set null;

alter table public.customers drop constraint if exists customers_family_not_self;
alter table public.customers add constraint customers_family_not_self check (family_head_id is null or family_head_id <> id);

create index if not exists customers_family_head_idx on public.customers (family_head_id);
