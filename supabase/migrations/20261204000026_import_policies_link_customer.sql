-- New policies from a Premium Due List or Commission Bill get a customer automatically.
-- Those files carry only the holder's name (no DOB / mobile / address), so matching is by name:
--   * exactly one active customer with the same name  → link to that customer;
--   * no customer with that name                       → create one with just the name
--                                                         (the agent fills DOB / mobile / address later,
--                                                          or the next Master Excel import does);
--   * two or more customers with that name             → leave unlinked for the agent to choose.
-- "Same name" ignores word order, punctuation, single letters and titles (SRI, SMT, MR …), and also
-- looks at the holder names on a customer's existing policies.
-- The rule runs as a BEFORE INSERT trigger, so apply_import_batch itself is unchanged.

-- Same normalisation as nameKey() in lib/utils/normalize.ts (stored in customers.name_key).
create or replace function public.name_key_of(p_name text)
returns text
language sql immutable
set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(upper(coalesce(p_name, '')),
    '\(LA\)|-\s*L\.?A\.?$', ' ', 'g'), '[^A-Z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g'));
$$;

-- Order-free key for matching: words sorted, titles and single letters dropped.
create or replace function public.name_match_key(p_name text)
returns text
language sql immutable
set search_path = ''
as $$
  select coalesce(string_agg(t, ' ' order by t), '')
  from unnest(string_to_array(public.name_key_of(p_name), ' ')) as t
  where length(t) > 1
    and t not in ('SRI', 'SHRI', 'SHREE', 'SMT', 'SHRIMATI', 'MR', 'MRS', 'MS', 'MISS', 'KUM', 'KUMARI', 'DR', 'LATE');
$$;

-- The customer for a holder name from an import: the single match, a new customer, or null if ambiguous.
create or replace function public.customer_for_import_name(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := public.name_match_key(p_name);
  v_ids uuid[];
  v_id  uuid;
begin
  if v_key = '' then
    return null;
  end if;
  select array_agg(distinct c.id) into v_ids
  from public.customers c
  where c.is_active
    and (public.name_match_key(c.full_name) = v_key
         or exists (select 1 from public.policies p
                    where p.customer_id = c.id and public.name_match_key(p.policyholder_name) = v_key));
  if coalesce(array_length(v_ids, 1), 0) = 1 then
    return v_ids[1];
  elsif coalesce(array_length(v_ids, 1), 0) > 1 then
    return null; -- several people with this name: the agent links it by hand
  end if;
  insert into public.customers (full_name, name_key)
  values (btrim(regexp_replace(p_name, '\s+', ' ', 'g')), public.name_key_of(p_name))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.customer_for_import_name(text) from public, anon, authenticated;

create or replace function public.policies_link_import_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.customer_id is null
     and new.source in ('PREMIUM_DUE_LIST', 'COMMISSION_BILL')
     and coalesce(btrim(new.policyholder_name), '') <> '' then
    new.customer_id := public.customer_for_import_name(new.policyholder_name);
  end if;
  return new;
end;
$$;

drop trigger if exists policies_link_import_customer on public.policies;
create trigger policies_link_import_customer
  before insert on public.policies
  for each row execute function public.policies_link_import_customer();

-- One-time: policies already imported without a customer get the same treatment (kept in history).
do $$
declare
  r     record;
  v_cid uuid;
begin
  for r in
    select id, policyholder_name from public.policies
    where customer_id is null and source in ('PREMIUM_DUE_LIST', 'COMMISSION_BILL')
    order by created_at
  loop
    v_cid := public.customer_for_import_name(r.policyholder_name);
    if v_cid is not null then
      update public.policies set customer_id = v_cid where id = r.id;
      insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value, update_reason)
      values (r.id, v_cid, 'policy.customer_id', null, v_cid::text, 'Linked automatically by name (imported policy without a customer)');
    end if;
  end loop;
end;
$$;
