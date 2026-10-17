-- Database backup: the agent login accounts (auth.users + auth.identities, including password
-- hashes) so a restored project keeps working logins. Generated columns are left out so the
-- rows can be inserted back as-is. Callable only with the service-role key (server code).
create or replace function public.backup_auth_export()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(to_jsonb(u) - 'confirmed_at' order by u.created_at)
      from auth.users u
      where u.id in (select user_id from public.admin_users)
    ), '[]'::jsonb),
    'identities', coalesce((
      select jsonb_agg(to_jsonb(i) - 'email' order by i.created_at)
      from auth.identities i
      where i.user_id in (select user_id from public.admin_users)
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.backup_auth_export() from public, anon, authenticated;
grant execute on function public.backup_auth_export() to service_role;
