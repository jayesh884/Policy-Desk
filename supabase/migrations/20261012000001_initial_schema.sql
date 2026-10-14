-- =====================================================================
-- LIC Agent Customer & Policy Management Portal — initial schema
-- =====================================================================
-- Conventions
--   * UUID primary keys; policy_number is a business identifier only.
--   * Agency codes are stored normalized WITHOUT the "LIC" prefix
--     (LIC0247287J -> 0247287J). See lib/utils/normalize.ts.
--   * F.U.P. is a month concept in LIC data. It is stored as the first day
--     of the month (first_unpaid_premium), with the source text retained in
--     first_unpaid_premium_source.
--   * Every table has RLS enabled. Admin access requires a row in
--     admin_users. Customers never query tables directly; the customer
--     portal reads through server code scoped to the verified session.
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin users
-- ---------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Agency codes managed by this agent
-- ---------------------------------------------------------------------
create table public.agency_codes (
  code       text primary key check (code ~ '^[0-9A-Z]{4,12}$'),
  label      text not null default '',
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------
create table public.customers (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null check (length(trim(full_name)) > 0),
  -- Upper-cased, single-spaced, punctuation-stripped name used for grouping.
  name_key       text not null,
  date_of_birth  date,
  mobile_number  text check (mobile_number is null or mobile_number ~ '^[0-9]{10}$'),
  email          text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address        text,
  is_active      boolean not null default true,
  portal_enabled boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index customers_name_key_dob_idx on public.customers (name_key, date_of_birth);
create index customers_mobile_idx on public.customers (mobile_number);
create index customers_full_name_trgm_idx on public.customers using gin (full_name gin_trgm_ops);
create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------
create table public.policies (
  id                          uuid primary key default gen_random_uuid(),
  -- Nullable: a policy first seen in a Premium Due List has no DOB, so it
  -- cannot be grouped automatically. The admin links it to a customer.
  customer_id                 uuid references public.customers (id) on delete set null,
  agency_code                 text not null check (agency_code ~ '^[0-9A-Z]{4,12}$'),
  policy_number               text not null check (policy_number ~ '^[0-9]{6,12}$'),
  policyholder_name           text not null,
  first_unpaid_premium        date check (first_unpaid_premium is null or extract(day from first_unpaid_premium) = 1),
  first_unpaid_premium_source text,
  sum_assured                 numeric(14, 2) check (sum_assured is null or sum_assured >= 0),
  plan_term_premium_term      text,
  plan_number                 text,
  policy_term                 integer,
  premium_paying_term         integer,
  date_of_commencement        date,
  payment_mode                text check (payment_mode is null or payment_mode in
                                ('Monthly', 'Quarterly', 'Half-Yearly', 'Yearly', 'SSS', 'Single')),
  premium_amount              numeric(12, 2) check (premium_amount is null or premium_amount >= 0),
  last_known_due_date         date,
  policy_status               text,
  -- Latest Premium Due List information, as reported by LIC.
  due_list_month              date,
  due_list_flag               text,
  due_list_installments       integer,
  due_list_total_premium      numeric(12, 2),
  source                      text not null default 'MANUAL'
                                check (source in ('EXCEL_MASTER', 'PREMIUM_DUE_LIST', 'MANUAL')),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint policies_agency_policy_unique unique (agency_code, policy_number)
);

create index policies_customer_idx on public.policies (customer_id);
create index policies_policy_number_idx on public.policies (policy_number);
create index policies_fup_idx on public.policies (first_unpaid_premium);
create index policies_mode_idx on public.policies (payment_mode);
create index policies_holder_trgm_idx on public.policies using gin (policyholder_name gin_trgm_ops);
create trigger policies_updated_at before update on public.policies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Import batches
-- ---------------------------------------------------------------------
create table public.import_batches (
  id                 uuid primary key default gen_random_uuid(),
  import_type        text not null check (import_type in ('EXCEL_MASTER', 'PREMIUM_DUE_LIST', 'COMMISSION_BILL')),
  original_filename  text not null,
  file_sha256        text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  storage_path       text,
  agency_code        text,
  reporting_period   date,
  batch_label        text,
  source_document_id text,
  status             text not null default 'STAGED'
                       check (status in ('STAGED', 'APPLIED', 'DISCARDED')),
  total_records      integer not null default 0,
  matched_records    integer not null default 0,
  new_records        integer not null default 0,
  updated_records    integer not null default 0,
  unchanged_records  integer not null default 0,
  unmatched_records  integer not null default 0,
  invalid_records    integer not null default 0,
  duplicate_records  integer not null default 0,
  review_records     integer not null default 0,
  summary            jsonb not null default '{}'::jsonb,
  uploaded_by        uuid references auth.users (id) on delete set null,
  uploaded_at        timestamptz not null default now(),
  applied_by         uuid references auth.users (id) on delete set null,
  applied_at         timestamptz,
  discarded_at       timestamptz
);

-- The same file cannot be staged twice unless the earlier batch was discarded.
create unique index import_batches_file_unique
  on public.import_batches (import_type, file_sha256) where status <> 'DISCARDED';
-- One applied commission batch per agency/month/batch number.
create unique index import_batches_commission_unique
  on public.import_batches (agency_code, reporting_period, batch_label)
  where import_type = 'COMMISSION_BILL' and status = 'APPLIED';
create index import_batches_uploaded_idx on public.import_batches (uploaded_at desc);
create index import_batches_status_idx on public.import_batches (status);

-- ---------------------------------------------------------------------
-- Import staging records
-- ---------------------------------------------------------------------
create table public.import_staging_records (
  id                  uuid primary key default gen_random_uuid(),
  batch_id            uuid not null references public.import_batches (id) on delete cascade,
  row_number          integer not null,
  agency_code         text,
  policy_number       text,
  source_values       jsonb not null,
  normalized_values   jsonb not null default '{}'::jsonb,
  matched_policy_id   uuid references public.policies (id) on delete set null,
  matched_customer_id uuid references public.customers (id) on delete set null,
  classification      text not null check (classification in
                        ('NEW_POLICY', 'UNCHANGED', 'CHANGED', 'FUP_CHANGED', 'UNMATCHED',
                         'DUPLICATE', 'INVALID', 'CONFLICT', 'MANUAL_REVIEW', 'COMMISSION')),
  -- What applying an APPROVED record does. Classification is for display/review.
  action              text not null check (action in ('CREATE', 'UPDATE', 'RECORD', 'NONE')),
  -- { "<scope>.<column>": { "old": <value>, "new": <value> } }, scope = policy | customer
  proposed_changes    jsonb not null default '{}'::jsonb,
  validation_errors   jsonb not null default '[]'::jsonb,
  conflict_details    jsonb not null default '[]'::jsonb,
  notes               jsonb not null default '[]'::jsonb,
  decision            text not null default 'PENDING' check (decision in ('PENDING', 'APPROVED', 'REJECTED')),
  decided_by          uuid references auth.users (id) on delete set null,
  decided_at          timestamptz,
  applied_at          timestamptz,
  apply_result        text,
  created_at          timestamptz not null default now(),
  unique (batch_id, row_number)
);

create index staging_batch_class_idx on public.import_staging_records (batch_id, classification);
create index staging_policy_idx on public.import_staging_records (agency_code, policy_number);

-- ---------------------------------------------------------------------
-- Premium Due List entries (one per policy per due month)
-- ---------------------------------------------------------------------
create table public.premium_due_entries (
  id                uuid primary key default gen_random_uuid(),
  import_batch_id   uuid not null references public.import_batches (id) on delete restrict,
  staging_record_id uuid references public.import_staging_records (id) on delete set null,
  policy_id         uuid references public.policies (id) on delete set null,
  agency_code       text not null,
  policy_number     text not null,
  due_month         date not null,
  policyholder_name text not null,
  date_of_commencement date,
  plan_term         text,
  payment_mode      text,
  fup               date not null,
  flag              text,
  installment_premium numeric(12, 2),
  installments_due  integer,
  gst               numeric(12, 2),
  total_premium     numeric(12, 2),
  estimated_commission numeric(12, 2),
  created_at        timestamptz not null default now(),
  unique (agency_code, policy_number, due_month)
);
create index premium_due_entries_policy_idx on public.premium_due_entries (policy_id);

-- ---------------------------------------------------------------------
-- Commission entries
-- ---------------------------------------------------------------------
create table public.commission_entries (
  id                uuid primary key default gen_random_uuid(),
  import_batch_id   uuid not null references public.import_batches (id) on delete restrict,
  staging_record_id uuid references public.import_staging_records (id) on delete set null,
  policy_id         uuid references public.policies (id) on delete set null,
  agency_code       text not null,
  policy_number     text not null,
  policyholder_name text not null,
  plan_term         text,
  due_date          date not null,
  risk_date         date,
  cbo               text,
  adjustment_date   date,
  premium           numeric(12, 2) not null,
  commission        numeric(12, 2) not null,
  reporting_period  date not null,
  batch_label       text not null,
  created_at        timestamptz not null default now(),
  -- Re-uploading the same bill can never duplicate a row.
  unique (agency_code, policy_number, due_date, reporting_period, batch_label)
);
create index commission_entries_policy_idx on public.commission_entries (policy_id);
create index commission_entries_period_idx on public.commission_entries (reporting_period);

-- ---------------------------------------------------------------------
-- Policy update history
-- ---------------------------------------------------------------------
create table public.policy_update_history (
  id                uuid primary key default gen_random_uuid(),
  policy_id         uuid not null references public.policies (id) on delete cascade,
  customer_id       uuid references public.customers (id) on delete set null,
  field_name        text not null,
  previous_value    text,
  new_value         text,
  source_import_id  uuid references public.import_batches (id) on delete set null,
  staging_record_id uuid references public.import_staging_records (id) on delete set null,
  updated_at        timestamptz not null default now(),
  updated_by        uuid references auth.users (id) on delete set null,
  update_reason     text not null
);
create index policy_history_policy_idx on public.policy_update_history (policy_id, updated_at desc);
create index policy_history_field_idx on public.policy_update_history (field_name, updated_at desc);

-- ---------------------------------------------------------------------
-- Audit logs
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_type  text not null check (actor_type in ('ADMIN', 'CUSTOMER', 'SYSTEM')),
  actor_id    uuid,
  action      text not null,
  entity_type text,
  entity_id   uuid,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------
-- Customer portal: OTP challenges, sessions, rate limits
-- (accessed only by server code with the service-role key)
-- ---------------------------------------------------------------------
create table public.customer_otp_challenges (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete cascade,
  code_hash   text,
  expires_at  timestamptz not null,
  attempts    integer not null default 0,
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index otp_customer_idx on public.customer_otp_challenges (customer_id, created_at desc);

create table public.customer_sessions (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.customers (id) on delete cascade,
  token_hash   text not null unique,
  expires_at   timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index customer_sessions_customer_idx on public.customer_sessions (customer_id);

create table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null
);

-- Atomic fixed-window rate limiter. Returns true when the call is allowed.
create or replace function public.rate_limit_hit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.admin_users             enable row level security;
alter table public.agency_codes            enable row level security;
alter table public.customers               enable row level security;
alter table public.policies                enable row level security;
alter table public.import_batches          enable row level security;
alter table public.import_staging_records  enable row level security;
alter table public.premium_due_entries     enable row level security;
alter table public.commission_entries      enable row level security;
alter table public.policy_update_history   enable row level security;
alter table public.audit_logs              enable row level security;
alter table public.customer_otp_challenges enable row level security;
alter table public.customer_sessions       enable row level security;
alter table public.rate_limits             enable row level security;

create policy admin_users_self_read on public.admin_users
  for select to authenticated using (user_id = auth.uid());
create policy admin_users_self_update on public.admin_users
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy agency_codes_admin on public.agency_codes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy customers_admin on public.customers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy policies_admin on public.policies
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy import_batches_admin on public.import_batches
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy staging_admin on public.import_staging_records
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy premium_due_entries_admin_read on public.premium_due_entries
  for select to authenticated using (public.is_admin());
create policy commission_entries_admin_read on public.commission_entries
  for select to authenticated using (public.is_admin());
create policy history_admin_read on public.policy_update_history
  for select to authenticated using (public.is_admin());
create policy history_admin_insert on public.policy_update_history
  for insert to authenticated with check (public.is_admin() and updated_by = auth.uid());
create policy audit_admin_read on public.audit_logs
  for select to authenticated using (public.is_admin());
create policy audit_admin_insert on public.audit_logs
  for insert to authenticated with check (public.is_admin() and actor_type = 'ADMIN' and actor_id = auth.uid());
-- customer_otp_challenges, customer_sessions, rate_limits: no policies => only service_role.

-- ---------------------------------------------------------------------
-- Apply an approved import batch atomically.
-- ---------------------------------------------------------------------
create or replace function public.apply_import_batch(p_batch_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid         uuid := auth.uid();
  v_batch       public.import_batches%rowtype;
  v_rec         public.import_staging_records%rowtype;
  v_policy      public.policies%rowtype;
  v_customer_id uuid;
  v_policy_id   uuid;
  v_key         text;
  v_change      jsonb;
  v_scope       text;
  v_column      text;
  v_type        text;
  v_differs     boolean;
  v_inserted    boolean;
  v_dup         text;
  v_n           jsonb;
  v_reason      text;
  v_created     integer := 0;
  v_updated     integer := 0;
  v_recorded    integer := 0;
  v_skipped     integer := 0;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_batch from public.import_batches where id = p_batch_id for update;
  if not found then
    raise exception 'Import batch not found';
  end if;
  if v_batch.status <> 'STAGED' then
    raise exception 'Import batch is already %', lower(v_batch.status);
  end if;
  if exists (select 1 from public.import_staging_records
             where batch_id = p_batch_id and decision = 'PENDING') then
    raise exception 'Resolve all records awaiting review before applying this import';
  end if;
  if exists (select 1 from public.import_staging_records
             where batch_id = p_batch_id and decision = 'APPROVED'
               and classification in ('INVALID', 'DUPLICATE', 'UNMATCHED')
               and action <> 'RECORD') then
    raise exception 'Invalid, duplicate or unmatched records cannot be approved';
  end if;
  if exists (select 1 from public.import_staging_records
             where batch_id = p_batch_id and decision = 'APPROVED'
               and jsonb_array_length(validation_errors) > 0) then
    raise exception 'Records with validation errors cannot be approved';
  end if;
  select string_agg(distinct policy_number, ', ') into v_dup
  from (select policy_number from public.import_staging_records
        where batch_id = p_batch_id and decision = 'APPROVED' and action in ('CREATE', 'UPDATE')
        group by agency_code, policy_number having count(*) > 1) d;
  if v_dup is not null then
    raise exception 'More than one approved row for policy %. Approve only one row per policy.', v_dup;
  end if;

  v_reason := case v_batch.import_type
    when 'EXCEL_MASTER' then 'Excel Master import'
    when 'PREMIUM_DUE_LIST' then 'Premium Due List import'
    else 'Commission Bill import' end
    || ': ' || v_batch.original_filename;

  for v_rec in
    select * from public.import_staging_records
    where batch_id = p_batch_id and decision = 'APPROVED' and applied_at is null
    order by row_number
  loop
    v_n := v_rec.normalized_values;
    v_policy_id := v_rec.matched_policy_id;

    -- ---------------- Commission rows: record only, never touch the policy.
    if v_rec.action = 'RECORD' then
      insert into public.commission_entries (
        import_batch_id, staging_record_id, policy_id, agency_code, policy_number, policyholder_name,
        plan_term, due_date, risk_date, cbo, adjustment_date, premium, commission, reporting_period, batch_label)
      values (
        p_batch_id, v_rec.id, v_policy_id, v_rec.agency_code, v_rec.policy_number, v_n->>'policyholder_name',
        v_n->>'plan_term', (v_n->>'due_date')::date, (v_n->>'risk_date')::date, v_n->>'cbo',
        (v_n->>'adjustment_date')::date, (v_n->>'premium')::numeric, (v_n->>'commission')::numeric,
        v_batch.reporting_period, v_batch.batch_label)
      on conflict (agency_code, policy_number, due_date, reporting_period, batch_label) do nothing;
      v_inserted := found;
      if v_inserted then v_recorded := v_recorded + 1; else v_skipped := v_skipped + 1; end if;
      update public.import_staging_records
        set applied_at = now(),
            apply_result = case when v_inserted then 'RECORDED' else 'ALREADY_RECORDED' end
        where id = v_rec.id;
      continue;
    end if;

    -- ---------------- New policies.
    if v_rec.action = 'CREATE' then
      if exists (select 1 from public.policies
                 where agency_code = v_rec.agency_code and policy_number = v_rec.policy_number) then
        raise exception 'Row %: policy % (%) already exists (created after this import was staged). Discard and re-upload the file.',
          v_rec.row_number, v_rec.policy_number, v_rec.agency_code;
      end if;

      v_customer_id := v_rec.matched_customer_id;
      if v_customer_id is null and v_batch.import_type = 'EXCEL_MASTER' then
        -- Group by normalized name + DOB (confirmed business rule).
        if (v_n->>'date_of_birth') is not null then
          select id into v_customer_id from public.customers
          where name_key = v_n->>'name_key' and date_of_birth = (v_n->>'date_of_birth')::date
          order by created_at limit 1;
        end if;
        if v_customer_id is null then
          insert into public.customers (full_name, name_key, date_of_birth, mobile_number, address)
          values (v_n->>'policyholder_name', v_n->>'name_key', (v_n->>'date_of_birth')::date,
                  v_n->>'mobile_number', v_n->>'address')
          returning id into v_customer_id;
        end if;
      end if;

      insert into public.policies (
        customer_id, agency_code, policy_number, policyholder_name, first_unpaid_premium,
        first_unpaid_premium_source, sum_assured, plan_term_premium_term, plan_number, policy_term,
        premium_paying_term, date_of_commencement, payment_mode, premium_amount,
        due_list_month, due_list_flag, due_list_installments, due_list_total_premium, source)
      values (
        v_customer_id, v_rec.agency_code, v_rec.policy_number, v_n->>'policyholder_name',
        (v_n->>'first_unpaid_premium')::date, v_n->>'first_unpaid_premium_source',
        (v_n->>'sum_assured')::numeric, v_n->>'plan_term_premium_term', v_n->>'plan_number',
        (v_n->>'policy_term')::integer, (v_n->>'premium_paying_term')::integer,
        (v_n->>'date_of_commencement')::date, v_n->>'payment_mode', (v_n->>'premium_amount')::numeric,
        (v_n->>'due_month')::date, v_n->>'flag', (v_n->>'installments_due')::integer,
        (v_n->>'total_premium')::numeric, v_batch.import_type)
      returning id into v_policy_id;

      insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value,
        source_import_id, staging_record_id, updated_by, update_reason)
      values (v_policy_id, v_customer_id, 'policy.created', null, v_rec.policy_number,
        p_batch_id, v_rec.id, v_uid, v_reason);
      v_created := v_created + 1;

    -- ---------------- Updates to an existing policy / its customer.
    elsif v_rec.action in ('UPDATE', 'NONE') then
      if v_policy_id is null then
        raise exception 'Row %: no matched policy', v_rec.row_number;
      end if;
      select * into v_policy from public.policies where id = v_policy_id for update;
      if not found then
        raise exception 'Row %: matched policy no longer exists', v_rec.row_number;
      end if;

      if v_rec.action = 'UPDATE' then
        for v_key, v_change in select * from jsonb_each(v_rec.proposed_changes) loop
          v_scope  := split_part(v_key, '.', 1);
          v_column := split_part(v_key, '.', 2);

          -- Whitelist of updatable columns and their SQL types.
          v_type := case
            when v_scope = 'policy' and v_column in ('policyholder_name', 'first_unpaid_premium_source',
                 'plan_term_premium_term', 'plan_number', 'payment_mode', 'due_list_flag') then 'text'
            when v_scope = 'policy' and v_column in ('first_unpaid_premium', 'date_of_commencement',
                 'due_list_month') then 'date'
            when v_scope = 'policy' and v_column in ('sum_assured', 'premium_amount', 'due_list_total_premium') then 'numeric'
            when v_scope = 'policy' and v_column in ('policy_term', 'premium_paying_term', 'due_list_installments') then 'integer'
            when v_scope = 'customer' and v_column in ('full_name', 'mobile_number', 'address') then 'text'
            when v_scope = 'customer' and v_column = 'date_of_birth' then 'date'
            else null end;
          if v_type is null then
            raise exception 'Row %: field % cannot be updated by imports', v_rec.row_number, v_key;
          end if;

          if v_scope = 'policy' then
            -- Optimistic concurrency: the stored value must still equal the value shown at review time.
            execute format('select %I is distinct from ($2)::%s from public.policies where id = $1', v_column, v_type)
              into v_differs using v_policy_id, v_change->>'old';
            if v_differs then
              raise exception 'Row %: % of policy % changed after this import was staged. Discard and re-upload the file.',
                v_rec.row_number, v_column, v_rec.policy_number;
            end if;
            execute format('update public.policies set %I = ($1)::%s where id = $2', v_column, v_type)
              using v_change->>'new', v_policy_id;
          else
            if v_policy.customer_id is null then
              raise exception 'Row %: policy % is not linked to a customer', v_rec.row_number, v_rec.policy_number;
            end if;
            execute format('select %I is distinct from ($2)::%s from public.customers where id = $1', v_column, v_type)
              into v_differs using v_policy.customer_id, v_change->>'old';
            if v_differs then
              raise exception 'Row %: customer % changed after this import was staged. Discard and re-upload the file.',
                v_rec.row_number, v_column;
            end if;
            execute format('update public.customers set %I = ($1)::%s where id = $2', v_column, v_type)
              using v_change->>'new', v_policy.customer_id;
            if v_column = 'full_name' then
              update public.customers set name_key = v_n->>'name_key' where id = v_policy.customer_id;
            end if;
          end if;

          -- Bookkeeping columns are not written to the history table.
          if v_key not in ('policy.first_unpaid_premium_source', 'policy.due_list_month', 'policy.due_list_flag',
                           'policy.due_list_installments', 'policy.due_list_total_premium') then
            insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value,
              source_import_id, staging_record_id, updated_by, update_reason)
            values (v_policy_id, v_policy.customer_id, v_key, v_change->>'old', v_change->>'new',
              p_batch_id, v_rec.id, v_uid, v_reason);
          end if;
        end loop;
        v_updated := v_updated + 1;
      end if;
    end if;

    -- Month-by-month due list history for every applied due-list row.
    if v_batch.import_type = 'PREMIUM_DUE_LIST' then
      insert into public.premium_due_entries (
        import_batch_id, staging_record_id, policy_id, agency_code, policy_number, due_month,
        policyholder_name, date_of_commencement, plan_term, payment_mode, fup, flag,
        installment_premium, installments_due, gst, total_premium, estimated_commission)
      values (
        p_batch_id, v_rec.id, v_policy_id, v_rec.agency_code, v_rec.policy_number, (v_n->>'due_month')::date,
        v_n->>'policyholder_name', (v_n->>'date_of_commencement')::date, v_n->>'plan_term',
        v_n->>'payment_mode', (v_n->>'first_unpaid_premium')::date, v_n->>'flag',
        (v_n->>'installment_premium')::numeric, (v_n->>'installments_due')::integer,
        (v_n->>'gst')::numeric, (v_n->>'total_premium')::numeric, (v_n->>'estimated_commission')::numeric)
      on conflict (agency_code, policy_number, due_month) do update set
        import_batch_id = excluded.import_batch_id,
        staging_record_id = excluded.staging_record_id,
        policy_id = excluded.policy_id,
        fup = excluded.fup,
        flag = excluded.flag,
        installment_premium = excluded.installment_premium,
        installments_due = excluded.installments_due,
        gst = excluded.gst,
        total_premium = excluded.total_premium,
        estimated_commission = excluded.estimated_commission;
    end if;

    update public.import_staging_records
      set applied_at = now(),
          matched_policy_id = v_policy_id,
          apply_result = case v_rec.action when 'CREATE' then 'CREATED' when 'UPDATE' then 'UPDATED' else 'NO_CHANGE' end
      where id = v_rec.id;
  end loop;

  update public.import_batches
    set status = 'APPLIED', applied_at = now(), applied_by = v_uid,
        summary = summary || jsonb_build_object('applied', jsonb_build_object(
          'policies_created', v_created, 'policies_updated', v_updated,
          'commission_recorded', v_recorded, 'commission_already_recorded', v_skipped))
    where id = p_batch_id;

  insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
  values ('ADMIN', v_uid, 'import.applied', 'import_batch', p_batch_id, jsonb_build_object(
    'import_type', v_batch.import_type, 'filename', v_batch.original_filename,
    'policies_created', v_created, 'policies_updated', v_updated,
    'commission_recorded', v_recorded, 'commission_already_recorded', v_skipped));

  return jsonb_build_object('policies_created', v_created, 'policies_updated', v_updated,
    'commission_recorded', v_recorded, 'commission_already_recorded', v_skipped);
end;
$$;

revoke all on function public.apply_import_batch(uuid) from public, anon;
grant execute on function public.apply_import_batch(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Dashboard statistics (single round-trip, admin only)
-- ---------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date;
begin
  if not public.is_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total_customers', (select count(*) from public.customers where is_active),
    'total_policies', (select count(*) from public.policies),
    'unlinked_policies', (select count(*) from public.policies where customer_id is null),
    'overdue_policies', (select count(*) from public.policies where first_unpaid_premium < v_month),
    'due_this_month', (select count(*) from public.policies where first_unpaid_premium = v_month),
    'due_next_month', (select count(*) from public.policies
                       where first_unpaid_premium = (v_month + interval '1 month')::date),
    'fup_updates_30d', (select count(distinct policy_id) from public.policy_update_history
                        where field_name = 'policy.first_unpaid_premium' and updated_at > now() - interval '30 days'),
    'imports_awaiting', (select count(*) from public.import_batches where status = 'STAGED'),
    'unmatched_staged', (select count(*) from public.import_staging_records s
                         join public.import_batches b on b.id = s.batch_id
                         where b.status = 'STAGED' and s.classification in ('UNMATCHED', 'NEW_POLICY')),
    'mode_breakdown', (select coalesce(jsonb_agg(jsonb_build_object('mode', m, 'count', c) order by c desc), '[]'::jsonb)
                       from (select coalesce(payment_mode, 'Unknown') m, count(*) c from public.policies group by 1) t),
    'annualized_premium', (select coalesce(sum(premium_amount * case payment_mode
                              when 'Monthly' then 12 when 'SSS' then 12 when 'Quarterly' then 4
                              when 'Half-Yearly' then 2 when 'Yearly' then 1 else 0 end), 0)
                           from public.policies),
    'fup_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'count', c) order by m), '[]'::jsonb)
                     from (select first_unpaid_premium m, count(*) c from public.policies
                           where first_unpaid_premium between (v_month - interval '5 months')::date
                                                          and (v_month + interval '6 months')::date
                           group by 1) t),
    'commission_by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
                              'premium', p, 'commission', c) order by m), '[]'::jsonb)
                            from (select reporting_period m, sum(premium) p, sum(commission) c
                                  from public.commission_entries
                                  where reporting_period >= (v_month - interval '11 months')::date
                                  group by 1) t)
  );
end;
$$;
revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;

-- ---------------------------------------------------------------------
-- Private storage bucket for original uploaded files (traceability)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imports', 'imports', false, 4194304, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/octet-stream'])
on conflict (id) do nothing;

create policy imports_bucket_admin_read on storage.objects
  for select to authenticated using (bucket_id = 'imports' and public.is_admin());
create policy imports_bucket_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'imports' and public.is_admin());
