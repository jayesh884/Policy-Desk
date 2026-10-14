-- Optional username for agent sign-in (Supabase Auth itself signs in by email).
alter table public.admin_users
  add column if not exists username text unique
  check (username is null or username ~ '^[a-z0-9._-]{3,40}$');

-- Resolves a username to the login email. Only callable with the service-role
-- key (server code), so usernames cannot be probed from the browser.
create or replace function public.admin_email_for_username(p_username text)
returns text
language sql stable security definer set search_path = public, auth
as $$
  select u.email
  from public.admin_users a
  join auth.users u on u.id = a.user_id
  where a.username = lower(trim(p_username));
$$;

revoke all on function public.admin_email_for_username(text) from public, anon, authenticated;
grant execute on function public.admin_email_for_username(text) to service_role;
