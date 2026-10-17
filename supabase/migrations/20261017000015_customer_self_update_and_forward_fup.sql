-- 1) Customers mark a premium paid themselves: the F.U.P. moves at once (status APPLIED);
--    the agent can take it back (status REVERTED).
-- 2) Imports never move an F.U.P. backwards (guard added to apply_import_batch; rest unchanged from 012).

alter table public.fup_update_requests drop constraint if exists fup_update_requests_status_check;
alter table public.fup_update_requests
  add constraint fup_update_requests_status_check check (status in ('PENDING', 'APPROVED', 'REJECTED', 'APPLIED', 'REVERTED'));

-- The decided_at trigger (010) stamps changes to any status; APPLIED rows are stamped on insert by the app.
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
  v_forward     boolean;
  v_fup_skipped boolean;
  v_merged      boolean;
  v_inserted    boolean;
  v_new_fup     date;
  v_cur_fup     date;
  v_fup_moved   boolean;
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

    -- ---------------- Commission rows: record the entry; move F.U.P. past the paid installment.
    if v_rec.action = 'RECORD' then
      -- A policy missing from the master is created once from the bill (no mode / F.U.P. yet).
      if v_policy_id is null and coalesce((v_n->>'create_policy')::boolean, false) then
        insert into public.policies (
          agency_code, policy_number, policyholder_name, date_of_commencement, plan_number, premium_amount, source)
        values (
          v_rec.agency_code, v_rec.policy_number, v_n->>'policyholder_name', (v_n->>'date_of_commencement')::date,
          v_n->>'plan_number', (v_n->>'premium_amount')::numeric, 'COMMISSION_BILL')
        on conflict (agency_code, policy_number) do nothing
        returning id into v_policy_id;
        if v_policy_id is not null then
          insert into public.policy_update_history (policy_id, field_name, previous_value, new_value,
            source_import_id, staging_record_id, updated_by, update_reason)
          values (v_policy_id, 'policy.created', null, v_rec.policy_number, p_batch_id, v_rec.id, v_uid, v_reason);
          v_created := v_created + 1;
        end if;
      end if;
      -- Link to the policy if it exists now (created above, earlier in this batch, or since staging).
      if v_policy_id is null then
        select id into v_policy_id from public.policies
        where agency_code = v_rec.agency_code and policy_number = v_rec.policy_number;
      end if;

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

      v_fup_moved := false;
      v_new_fup := (v_rec.proposed_changes->'policy.first_unpaid_premium'->>'new')::date;
      if v_policy_id is not null and v_new_fup is not null then
        select * into v_policy from public.policies where id = v_policy_id for update;
        if found and (v_policy.first_unpaid_premium is null or v_policy.first_unpaid_premium < v_new_fup) then
          insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value,
            source_import_id, staging_record_id, updated_by, update_reason)
          values (v_policy_id, v_policy.customer_id, 'policy.first_unpaid_premium', v_policy.first_unpaid_premium::text,
            v_new_fup::text, p_batch_id, v_rec.id, v_uid,
            v_reason || ' (premium due ' || to_char((v_n->>'due_date')::date, 'DD/MM/YYYY') || ' paid)');
          update public.policies
            set first_unpaid_premium = v_new_fup,
                first_unpaid_premium_source = coalesce(v_rec.proposed_changes->'policy.first_unpaid_premium_source'->>'new',
                                                       'Commission bill')
            where id = v_policy_id;
          v_updated := v_updated + 1;
          v_fup_moved := true;
        end if;
      end if;

      update public.import_staging_records
        set applied_at = now(),
            matched_policy_id = v_policy_id,
            apply_result = case when v_inserted then 'RECORDED' else 'ALREADY_RECORDED' end
                           || case when v_fup_moved then '_FUP_UPDATED' else '' end
        where id = v_rec.id;
      continue;
    end if;

    -- ---------------- New policies.
    v_merged := false;
    if v_rec.action = 'CREATE' then
      select * into v_policy from public.policies
        where agency_code = v_rec.agency_code and policy_number = v_rec.policy_number for update;
      if found then
        -- Created since staging (e.g. by another file applied first): merge instead of failing.
        v_merged := true;
        v_policy_id := v_policy.id;
        if (v_n->>'first_unpaid_premium') is not null
           and (v_policy.first_unpaid_premium is null or v_policy.first_unpaid_premium < (v_n->>'first_unpaid_premium')::date) then
          insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value,
            source_import_id, staging_record_id, updated_by, update_reason)
          values (v_policy_id, v_policy.customer_id, 'policy.first_unpaid_premium', v_policy.first_unpaid_premium::text,
            v_n->>'first_unpaid_premium', p_batch_id, v_rec.id, v_uid, v_reason);
          update public.policies set first_unpaid_premium = (v_n->>'first_unpaid_premium')::date,
            first_unpaid_premium_source = v_n->>'first_unpaid_premium_source'
          where id = v_policy_id;
        end if;
        -- Fill gaps only; newer due-list info is never replaced by an older list.
        update public.policies set
          payment_mode = coalesce(payment_mode, v_n->>'payment_mode'),
          date_of_commencement = coalesce(date_of_commencement, (v_n->>'date_of_commencement')::date),
          plan_term_premium_term = coalesce(plan_term_premium_term, v_n->>'plan_term_premium_term'),
          plan_number = coalesce(plan_number, v_n->>'plan_number'),
          policy_term = coalesce(policy_term, (v_n->>'policy_term')::integer),
          premium_amount = coalesce(premium_amount, (v_n->>'premium_amount')::numeric),
          due_list_month = case when (v_n->>'due_month') is not null and (due_list_month is null or due_list_month <= (v_n->>'due_month')::date)
                                then (v_n->>'due_month')::date else due_list_month end,
          due_list_flag = case when (v_n->>'due_month') is not null and (due_list_month is null or due_list_month <= (v_n->>'due_month')::date)
                               then v_n->>'flag' else due_list_flag end,
          due_list_installments = case when (v_n->>'due_month') is not null and (due_list_month is null or due_list_month <= (v_n->>'due_month')::date)
                                       then (v_n->>'installments_due')::integer else due_list_installments end,
          due_list_total_premium = case when (v_n->>'due_month') is not null and (due_list_month is null or due_list_month <= (v_n->>'due_month')::date)
                                        then (v_n->>'total_premium')::numeric else due_list_total_premium end
        where id = v_policy_id;
        v_updated := v_updated + 1;
      end if;
    end if;

    if v_rec.action = 'CREATE' and not v_merged then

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
        due_list_month, due_list_flag, due_list_installments, due_list_total_premium, source,
        maturity_date, policy_status)
      values (
        v_customer_id, v_rec.agency_code, v_rec.policy_number, v_n->>'policyholder_name',
        (v_n->>'first_unpaid_premium')::date, v_n->>'first_unpaid_premium_source',
        (v_n->>'sum_assured')::numeric, v_n->>'plan_term_premium_term', v_n->>'plan_number',
        (v_n->>'policy_term')::integer, (v_n->>'premium_paying_term')::integer,
        (v_n->>'date_of_commencement')::date, v_n->>'payment_mode', (v_n->>'premium_amount')::numeric,
        (v_n->>'due_month')::date, v_n->>'flag', (v_n->>'installments_due')::integer,
        (v_n->>'total_premium')::numeric, v_batch.import_type,
        (v_n->>'maturity_date')::date, v_n->>'policy_status')
      returning id into v_policy_id;

      insert into public.policy_update_history (policy_id, customer_id, field_name, previous_value, new_value,
        source_import_id, staging_record_id, updated_by, update_reason)
      values (v_policy_id, v_customer_id, 'policy.created', null, v_rec.policy_number,
        p_batch_id, v_rec.id, v_uid, v_reason);
      v_created := v_created + 1;

      -- Commission / due rows recorded before this policy existed are linked now.
      update public.commission_entries set policy_id = v_policy_id
        where policy_id is null and agency_code = v_rec.agency_code and policy_number = v_rec.policy_number;
      update public.premium_due_entries set policy_id = v_policy_id
        where policy_id is null and agency_code = v_rec.agency_code and policy_number = v_rec.policy_number;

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
        v_fup_skipped := false;
        for v_key, v_change in select * from jsonb_each(v_rec.proposed_changes) loop
          v_scope  := split_part(v_key, '.', 1);
          v_column := split_part(v_key, '.', 2);

          -- Whitelist of updatable columns and their SQL types.
          v_type := case
            when v_scope = 'policy' and v_column in ('policyholder_name', 'first_unpaid_premium_source',
                 'plan_term_premium_term', 'plan_number', 'payment_mode', 'due_list_flag', 'policy_status') then 'text'
            when v_scope = 'policy' and v_column in ('first_unpaid_premium', 'date_of_commencement',
                 'due_list_month', 'maturity_date') then 'date'
            when v_scope = 'policy' and v_column in ('sum_assured', 'premium_amount', 'due_list_total_premium') then 'numeric'
            when v_scope = 'policy' and v_column in ('policy_term', 'premium_paying_term', 'due_list_installments') then 'integer'
            when v_scope = 'customer' and v_column in ('full_name', 'mobile_number', 'address') then 'text'
            when v_scope = 'customer' and v_column = 'date_of_birth' then 'date'
            else null end;
          if v_type is null then
            raise exception 'Row %: field % cannot be updated by imports', v_rec.row_number, v_key;
          end if;

          if v_scope = 'policy' then
            -- F.U.P. never moves backwards through an import (it may only be cleared to NULL,
            -- e.g. when the master marks the policy "No premium due").
            if v_column = 'first_unpaid_premium' and (v_change->>'new') is not null then
              select first_unpaid_premium into v_cur_fup from public.policies where id = v_policy_id;
              if v_cur_fup is not null and (v_change->>'new')::date <= v_cur_fup then
                v_fup_skipped := true;
                continue;
              end if;
            end if;
            -- Optimistic concurrency: the stored value must still equal the value shown at review time.
            execute format('select %I is distinct from ($2)::%s from public.policies where id = $1', v_column, v_type)
              into v_differs using v_policy_id, v_change->>'old';
            if v_column = 'first_unpaid_premium_source' and v_fup_skipped then
              continue;
            end if;
            if v_differs then
              -- The stored value changed since staging (e.g. another due list was applied first).
              if v_column = 'first_unpaid_premium' then
                -- Apply only if it still moves F.U.P. forward; never move it backwards.
                execute format('select coalesce(%I < ($2)::date, true) from public.policies where id = $1', v_column)
                  into v_forward using v_policy_id, v_change->>'new';
                if not coalesce(v_forward, false) then
                  v_fup_skipped := true;
                  continue;
                end if;
              elsif v_change->>'old' is null and v_column in ('payment_mode', 'date_of_commencement', 'plan_term_premium_term',
                    'plan_number', 'policy_term', 'premium_amount') then
                continue; -- gap already filled meanwhile; never overwrite
              elsif v_column like 'due_list\_%' or v_column = 'first_unpaid_premium_source' then
                if v_policy.due_list_month is not null and (v_n->>'due_month') is not null
                   and v_policy.due_list_month > (v_n->>'due_month')::date then
                  continue; -- a newer due list is already applied
                end if;
              else
                raise exception 'Row %: % of policy % changed after this import was staged. Discard and re-upload the file.',
                  v_rec.row_number, v_column, v_rec.policy_number;
              end if;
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
          apply_result = case when v_merged then 'MERGED' else
                           case v_rec.action when 'CREATE' then 'CREATED' when 'UPDATE' then 'UPDATED' else 'NO_CHANGE' end end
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
