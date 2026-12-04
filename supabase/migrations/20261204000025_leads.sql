-- Leads: proposal details the agent fills on the phone while onboarding a new customer
-- (LIC Form 300 adult / Form 360 child). All answers live in `data` (jsonb, one key per section);
-- name and mobile are copied out for search. Photos and signatures are files in the private
-- "lead-files" bucket; `data` keeps only their storage paths.
create table if not exists public.leads (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('ADULT', 'CHILD')),
  status       text not null default 'DRAFT' check (status in ('DRAFT', 'COMPLETED', 'EXPORTED', 'CONVERTED')),
  display_name text not null default '' check (length(display_name) <= 200),
  mobile       text check (mobile is null or length(mobile) <= 15),
  data         jsonb not null default '{}'::jsonb,
  customer_id  uuid references public.customers (id) on delete set null,
  policy_id    uuid references public.policies (id) on delete set null,
  exported_at  timestamptz,
  converted_at timestamptz,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists leads_updated_idx on public.leads (updated_at desc);
create index if not exists leads_status_idx on public.leads (status, kind);

alter table public.leads enable row level security;
drop policy if exists leads_admin on public.leads;
create policy leads_admin on public.leads
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Agent details printed on every lead PDF (one row).
create table if not exists public.agent_settings (
  id             boolean primary key default true check (id),
  agent_name     text check (agent_name is null or length(agent_name) <= 120),
  agent_code     text check (agent_code is null or length(agent_code) <= 30),
  branch         text check (branch is null or length(branch) <= 120),
  licence_no     text check (licence_no is null or length(licence_no) <= 40),
  licence_expiry date,
  mobile         text check (mobile is null or length(mobile) <= 15),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references auth.users (id) on delete set null
);

alter table public.agent_settings enable row level security;
drop policy if exists agent_settings_admin on public.agent_settings;
create policy agent_settings_admin on public.agent_settings
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Private bucket for lead photos, documents and signatures (read through the app only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lead-files', 'lead-files', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists lead_files_bucket_admin on storage.objects;
create policy lead_files_bucket_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'lead-files' and (select public.is_admin()))
  with check (bucket_id = 'lead-files' and (select public.is_admin()));

-- Height / weight as on LIC record (needed for revivals); editable on the policy page.
alter table public.policies
  add column if not exists height_cm numeric(5, 1) check (height_cm is null or (height_cm > 30 and height_cm < 260)),
  add column if not exists weight_kg numeric(5, 1) check (weight_kg is null or (weight_kg > 1 and weight_kg < 400));
