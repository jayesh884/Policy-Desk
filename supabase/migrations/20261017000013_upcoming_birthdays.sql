-- Customers whose birthday falls in the next p_days days (today included), India time.
-- A 29 Feb birthday is celebrated on 28 Feb in non-leap years (interval arithmetic clamps it).
create or replace function public.upcoming_birthdays(p_days integer default 30)
returns table (
  id uuid,
  full_name text,
  date_of_birth date,
  mobile_number text,
  next_birthday date,
  turning integer,
  days_left integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with today as (
    select (now() at time zone 'Asia/Kolkata')::date as d
  ),
  base as (
    select c.id, c.full_name, c.date_of_birth, c.mobile_number,
           (extract(year from t.d) - extract(year from c.date_of_birth))::integer as y,
           t.d
    from public.customers c, today t
    where c.is_active and c.date_of_birth is not null
  ),
  nb as (
    select b.*,
           case when (b.date_of_birth + make_interval(years => b.y))::date >= b.d
                then b.y else b.y + 1 end as turning_age
    from base b
  )
  select n.id, n.full_name, n.date_of_birth, n.mobile_number,
         (n.date_of_birth + make_interval(years => n.turning_age))::date as next_birthday,
         n.turning_age as turning,
         ((n.date_of_birth + make_interval(years => n.turning_age))::date - n.d) as days_left
  from nb n
  where ((n.date_of_birth + make_interval(years => n.turning_age))::date - n.d) between 0 and greatest(p_days, 0)
  order by days_left, n.full_name;
$$;

grant execute on function public.upcoming_birthdays(integer) to authenticated;
