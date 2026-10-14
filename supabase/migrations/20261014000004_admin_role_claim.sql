-- Put the admin flag into the user's JWT (app_metadata.portal_role) so the app can
-- authorize page loads locally without an extra database round-trip.
-- Users cannot edit app_metadata. RLS still checks admin_users on every query.

create or replace function public.sync_admin_role_claim()
returns trigger
language plpgsql security definer set search_path = public, auth
as $$
begin
  if tg_op = 'DELETE' then
    update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'portal_role'
    where id = old.user_id;
    return old;
  end if;
  update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('portal_role', 'admin', 'full_name', new.full_name)
  where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists admin_users_sync_claim on public.admin_users;
create trigger admin_users_sync_claim
  after insert or update or delete on public.admin_users
  for each row execute function public.sync_admin_role_claim();

-- Backfill existing admins.
update auth.users u
  set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('portal_role', 'admin', 'full_name', a.full_name)
from public.admin_users a
where a.user_id = u.id;
