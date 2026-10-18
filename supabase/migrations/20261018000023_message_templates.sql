-- WhatsApp message templates edited by the agent (English / Hindi / Gujarati) and one image
-- per reminder type. Rows only exist for edited templates; the app falls back to its defaults.
create table if not exists public.message_templates (
  kind       text not null check (kind in ('premium_due', 'premium_overdue', 'followup', 'birthday', 'survival_benefit', 'maturity')),
  lang       text not null check (lang in ('en', 'hi', 'gu')),
  body       text not null check (length(body) between 1 and 4000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (kind, lang)
);

create table if not exists public.message_images (
  kind         text primary key check (kind in ('premium', 'birthday', 'survival_benefit', 'maturity')),
  storage_path text not null,
  overlay      boolean not null default true,
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users (id) on delete set null
);

alter table public.message_templates enable row level security;
alter table public.message_images enable row level security;
drop policy if exists message_templates_admin on public.message_templates;
create policy message_templates_admin on public.message_templates
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists message_images_admin on public.message_images;
create policy message_images_admin on public.message_images
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Private bucket for the reminder images (read through short-lived signed URLs).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('message-images', 'message-images', false, 3145728, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists message_images_bucket_admin on storage.objects;
create policy message_images_bucket_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'message-images' and (select public.is_admin()))
  with check (bucket_id = 'message-images' and (select public.is_admin()));
