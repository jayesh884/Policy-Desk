-- Whole-life plans (e.g. Jeevan Umang, Jeevan Utsav): sum payable on reaching age 100.
alter table public.policies
  add column if not exists age100_benefit numeric(14, 2);
