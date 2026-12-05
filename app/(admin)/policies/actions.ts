"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { policySchema, type PolicyInput } from "@/lib/validations/policy";
import { nameKey, nextFupMonth, parsePlanTerm } from "@/lib/utils/normalize";
import { customerSchema, type CustomerInput } from "@/lib/validations/customer";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const TRACKED = [
  "customer_id",
  "policyholder_name",
  "first_unpaid_premium",
  "sum_assured",
  "plan_term_premium_term",
  "date_of_commencement",
  "maturity_date",
  "payment_mode",
  "premium_amount",
  "policy_status",
  "agency_code",
  "policy_number",
  "maturity_amount",
  "age100_benefit",
  "last_premium_date",
  "nominee_name",
  "nominee_relation",
  "nominee_age",
] as const;

function addYearsIso(iso: string, years: number): string {
  const y = Number(iso.slice(0, 4)) + years;
  const m = Number(iso.slice(5, 7));
  const d = Math.min(Number(iso.slice(8, 10)), new Date(Date.UTC(y, m, 0)).getUTCDate());
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function toRow(v: ReturnType<typeof policySchema.parse>) {
  const plan = v.plan_term_premium_term ? parsePlanTerm(v.plan_term_premium_term) : null;
  return {
    customer_id: v.customer_id ?? null,
    agency_code: v.agency_code,
    policy_number: v.policy_number,
    policyholder_name: v.policyholder_name,
    first_unpaid_premium: v.fup_month ?? null,
    sum_assured: v.sum_assured ?? null,
    plan_term_premium_term: v.plan_term_premium_term ?? null,
    plan_number: plan?.plan ?? null,
    policy_term: plan?.term ?? null,
    premium_paying_term: plan?.ppt ?? null,
    date_of_commencement: v.date_of_commencement ?? null,
    // Maturity: as entered, else D.O.C. + policy term.
    maturity_date: v.maturity_date ?? (v.date_of_commencement && plan?.term ? addYearsIso(v.date_of_commencement, plan.term) : null),
    payment_mode: v.payment_mode ?? null,
    premium_amount: v.premium_amount ?? null,
    policy_status: v.policy_status ?? null,
    maturity_amount: v.maturity_amount ?? null,
    age100_benefit: v.age100_benefit ?? null,
    last_premium_date: v.last_premium_date ?? null,
    nominee_name: v.nominee_name ?? null,
    nominee_relation: v.nominee_relation ?? null,
    nominee_age: v.nominee_age ?? null,
  };
}

export async function createPolicyAction(input: PolicyInput): Promise<ActionResult<{ id: string }>> {
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const ctx = await requireAdminAction();
    const row = toRow(parsed.data);
    const { data, error } = await ctx.supabase.from("policies").insert({ ...row, source: "MANUAL" }).select("id").single();
    if (error) {
      if (error.code === "23505") return { ok: false, error: "A policy with this agency code and policy number already exists." };
      return { ok: false, error: error.message };
    }
    await ctx.supabase.from("policy_update_history").insert({
      policy_id: data.id,
      customer_id: row.customer_id,
      field_name: "policy.created",
      new_value: row.policy_number,
      updated_by: ctx.userId,
      update_reason: parsed.data.reason || "Created manually",
    });
    await writeAudit(ctx, "policy.created", "policy", data.id, { policy_number: row.policy_number, agency_code: row.agency_code });
    revalidatePath("/policies");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * "Add customer" with full details: the customer and their first policy in one step.
 * Required: name, date of birth and policy number. A customer with the same name and DOB
 * is reused (the grouping rule), so the policy joins the existing profile.
 */
export async function createCustomerWithPolicyAction(input: {
  customer: CustomerInput;
  policy: PolicyInput;
}): Promise<ActionResult<{ customerId: string; policyId: string; reused: boolean }>> {
  const c = customerSchema.safeParse(input.customer);
  if (!c.success) return { ok: false, error: c.error.issues[0].message };
  if (!c.data.date_of_birth) return { ok: false, error: "Date of birth is required" };
  const p = policySchema.safeParse({ ...input.policy, policyholder_name: input.policy.policyholder_name || c.data.full_name });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };

  try {
    const ctx = await requireAdminAction();
    const row = toRow(p.data);
    const { data: clash } = await ctx.supabase
      .from("policies")
      .select("id")
      .eq("agency_code", row.agency_code)
      .eq("policy_number", row.policy_number)
      .maybeSingle();
    if (clash) return { ok: false, error: `Policy ${row.policy_number} already exists under agency ${row.agency_code}.` };

    const key = nameKey(c.data.full_name);
    const { data: existing } = await ctx.supabase
      .from("customers")
      .select("id")
      .eq("name_key", key)
      .eq("date_of_birth", c.data.date_of_birth)
      .order("created_at")
      .limit(1)
      .maybeSingle();

    let customerId = existing?.id as string | undefined;
    const reused = !!customerId;
    if (customerId) {
      // Fill the existing profile's empty contact fields from the form; never overwrite.
      const { data: cur } = await ctx.supabase.from("customers").select("mobile_number, email, address").eq("id", customerId).single();
      const fill = Object.fromEntries(
        (["mobile_number", "email", "address"] as const)
          .filter((k) => !cur?.[k] && c.data[k])
          .map((k) => [k, c.data[k]]),
      );
      if (Object.keys(fill).length) await ctx.supabase.from("customers").update(fill).eq("id", customerId);
    } else {
      const { data: created, error } = await ctx.supabase
        .from("customers")
        .insert({ ...c.data, name_key: key })
        .select("id")
        .single();
      if (error) return { ok: false, error: error.message };
      customerId = created.id as string;
      await writeAudit(ctx, "customer.created", "customer", customerId, { full_name: c.data.full_name });
    }

    const { data: pol, error: pErr } = await ctx.supabase
      .from("policies")
      .insert({ ...row, customer_id: customerId, source: "MANUAL" })
      .select("id")
      .single();
    if (pErr) {
      if (!reused) await ctx.supabase.from("customers").delete().eq("id", customerId);
      return { ok: false, error: pErr.code === "23505" ? "A policy with this agency code and policy number already exists." : pErr.message };
    }
    await ctx.supabase.from("policy_update_history").insert({
      policy_id: pol.id,
      customer_id: customerId,
      field_name: "policy.created",
      new_value: row.policy_number,
      updated_by: ctx.userId,
      update_reason: p.data.reason || "Created with the customer (Add customer)",
    });
    await writeAudit(ctx, "policy.created", "policy", pol.id, { policy_number: row.policy_number, agency_code: row.agency_code, customer_reused: reused });
    revalidatePath("/customers");
    revalidatePath("/policies");
    return { ok: true, data: { customerId, policyId: pol.id, reused } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Manual correction. A reason is mandatory and every changed field is written to history. */
/** Returns how many contact fields changed, or an error message. `undefined` values are left alone. */
async function saveContact(
  ctx: Awaited<ReturnType<typeof requireAdminAction>>,
  customerId: string | null,
  mobile: string | null | undefined,
  email: string | null | undefined,
  reason: string,
): Promise<number | string> {
  if (!customerId || (mobile === undefined && email === undefined)) return 0;
  const { data: c } = await ctx.supabase.from("customers").select("mobile_number, email").eq("id", customerId).maybeSingle();
  if (!c) return 0;
  const next: Record<string, string | null> = {};
  if (mobile !== undefined && (c.mobile_number ?? null) !== mobile) next.mobile_number = mobile;
  if (email !== undefined && (c.email ?? null) !== email) next.email = email;
  const keys = Object.keys(next);
  if (!keys.length) return 0;
  const { error } = await ctx.supabase.from("customers").update(next).eq("id", customerId);
  if (error) return error.message;
  const { data: pols } = await ctx.supabase.from("policies").select("id").eq("customer_id", customerId);
  const rows = (pols ?? []).flatMap((p) =>
    keys.map((k) => ({
      policy_id: p.id,
      customer_id: customerId,
      field_name: `customer.${k}`,
      previous_value: (c as Record<string, string | null>)[k] ?? null,
      new_value: next[k],
      updated_by: ctx.userId,
      update_reason: `Manual correction: ${reason}`,
    })),
  );
  if (rows.length) await ctx.supabase.from("policy_update_history").insert(rows);
  await writeAudit(ctx, "customer.updated", "customer", customerId, { fields: keys, from: "policy correction" });
  revalidatePath(`/customers/${customerId}`);
  revalidatePath("/customers");
  return keys.length;
}

export async function updatePolicyAction(id: string, input: PolicyInput): Promise<ActionResult> {
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!parsed.data.reason || parsed.data.reason.length < 3) return { ok: false, error: "Please give a reason for this correction." };
  try {
    const ctx = await requireAdminAction();
    const { data: before } = await ctx.supabase.from("policies").select("*").eq("id", id).maybeSingle();
    if (!before) return { ok: false, error: "Policy not found" };

    const row = toRow(parsed.data);
    // Policy No. + Agency Code identify a policy: a corrected number must not belong to another policy.
    const keyChanged = row.agency_code !== before.agency_code || row.policy_number !== before.policy_number;
    if (keyChanged) {
      const { data: clash } = await ctx.supabase
        .from("policies")
        .select("id, policyholder_name")
        .eq("agency_code", row.agency_code)
        .eq("policy_number", row.policy_number)
        .neq("id", id)
        .maybeSingle();
      if (clash) return { ok: false, error: `Policy ${row.policy_number} (agency ${row.agency_code}) already exists for ${clash.policyholder_name}. Policy numbers must be unique.` };
    }
    const changed = TRACKED.filter((k) => String(before[k] ?? "") !== String((row as Record<string, unknown>)[k] ?? "") &&
      !(typeof before[k] === "number" && Number(before[k]) === Number((row as Record<string, unknown>)[k])));

    // Mobile / email live on the linked customer: update them there (with history on all their policies).
    const contactChanged = await saveContact(ctx, row.customer_id, parsed.data.contact_mobile, parsed.data.contact_email, parsed.data.reason!);
    if (typeof contactChanged === "string") return { ok: false, error: contactChanged };
    if (changed.length === 0) {
      revalidatePath(`/policies/${id}`);
      return { ok: true };
    }

    const { error } = await ctx.supabase.from("policies").update(row).eq("id", id);
    if (error) {
      if (/policies_agency_policy_unique/.test(error.message)) return { ok: false, error: `Policy ${row.policy_number} already exists. Policy numbers must be unique.` };
      return { ok: false, error: error.message };
    }
    if (keyChanged) {
      // Due-list and commission rows are matched by agency code + policy number: move them along.
      for (const table of ["premium_due_entries", "commission_entries"] as const) {
        const { error: moveErr } = await ctx.supabase
          .from(table)
          .update({ agency_code: row.agency_code, policy_number: row.policy_number })
          .eq("agency_code", before.agency_code)
          .eq("policy_number", before.policy_number);
        if (moveErr) return { ok: false, error: `Policy saved, but its ${table === "premium_due_entries" ? "due-list" : "commission"} rows could not be moved: ${moveErr.message}` };
      }
    }

    await ctx.supabase.from("policy_update_history").insert(
      changed.map((k) => ({
        policy_id: id,
        customer_id: row.customer_id,
        field_name: `policy.${k}`,
        previous_value: before[k] === null ? null : String(before[k]),
        new_value: (row as Record<string, unknown>)[k] === null ? null : String((row as Record<string, unknown>)[k]),
        updated_by: ctx.userId,
        update_reason: `Manual correction: ${parsed.data.reason}`,
      })),
    );
    await writeAudit(ctx, "policy.updated", "policy", id, { fields: changed, reason: parsed.data.reason });
    revalidatePath(`/policies/${id}`);
    revalidatePath("/policies");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function linkPolicyCustomerAction(policyId: string, customerId: string | null): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const { data: before } = await ctx.supabase.from("policies").select("customer_id").eq("id", policyId).maybeSingle();
    if (!before) return { ok: false, error: "Policy not found" };
    if (before.customer_id === customerId) return { ok: true };
    const { error } = await ctx.supabase.from("policies").update({ customer_id: customerId }).eq("id", policyId);
    if (error) return { ok: false, error: error.message };
    await ctx.supabase.from("policy_update_history").insert({
      policy_id: policyId,
      customer_id: customerId,
      field_name: "policy.customer_id",
      previous_value: before.customer_id,
      new_value: customerId,
      updated_by: ctx.userId,
      update_reason: customerId ? "Linked to customer" : "Unlinked from customer",
    });
    await writeAudit(ctx, "policy.customer_linked", "policy", policyId, { from: before.customer_id, to: customerId });

    // The old profile may now have no policies: carry its contact details over and retire it,
    // so the Customers list does not show an empty duplicate.
    if (before.customer_id) {
      const { count } = await ctx.supabase.from("policies").select("id", { count: "exact", head: true }).eq("customer_id", before.customer_id);
      if (!count) {
        if (customerId) {
          const [{ data: oldC }, { data: newC }] = await Promise.all([
            ctx.supabase.from("customers").select("mobile_number, email, address").eq("id", before.customer_id).maybeSingle(),
            ctx.supabase.from("customers").select("mobile_number, email, address").eq("id", customerId).maybeSingle(),
          ]);
          const fill = Object.fromEntries(
            (["mobile_number", "email", "address"] as const).filter((k) => oldC?.[k] && !newC?.[k]).map((k) => [k, oldC![k]]),
          );
          if (Object.keys(fill).length) await ctx.supabase.from("customers").update(fill).eq("id", customerId);
        }
        await ctx.supabase.from("customers").update({ is_active: false, portal_enabled: false }).eq("id", before.customer_id);
        await writeAudit(ctx, "customer.deactivated_empty", "customer", before.customer_id, { reason: "last policy linked to another customer", to: customerId });
      }
    }
    revalidatePath(`/policies/${policyId}`);
    revalidatePath("/customers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Creates a customer from an unlinked policy's holder and links it. */
export async function createCustomerForPolicyAction(
  policyId: string,
  input: { full_name: string; date_of_birth: string | null; mobile_number: string | null },
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireAdminAction();
    const { customerSchema } = await import("@/lib/validations/customer");
    const { nameKey } = await import("@/lib/utils/normalize");
    const parsed = customerSchema.safeParse({ ...input, is_active: true });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    const { data, error } = await ctx.supabase
      .from("customers")
      .insert({ ...parsed.data, name_key: nameKey(parsed.data.full_name) })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "customer.created", "customer", data.id, { from_policy: policyId });
    const linked = await linkPolicyCustomerAction(policyId, data.id);
    if (!linked.ok) return linked;
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Agent confirms one installment was paid: F.U.P. moves forward by the payment mode
 * (Monthly +1, Quarterly +3, Half-Yearly +6, Yearly +12 months). The next LIC due list
 * confirms it; an earlier due-list F.U.P. would then be shown as a conflict.
 */
export async function markPremiumPaidAction(policyId: string, expectedFup: string): Promise<ActionResult<{ fup: string }>> {
  try {
    const ctx = await requireAdminAction();
    const { data: p } = await ctx.supabase
      .from("policies")
      .select("id, customer_id, policy_number, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status")
      .eq("id", policyId)
      .maybeSingle();
    if (!p) return { ok: false, error: "Policy not found" };
    if (!p.first_unpaid_premium) return { ok: false, error: "This policy has no F.U.P. to update." };
    const { hasPremiumDue } = await import("@/lib/utils/policy-status");
    if (!hasPremiumDue(p)) return { ok: false, error: "No premium is due on this policy (all premiums paid, matured or marked)." };
    if (p.first_unpaid_premium !== expectedFup) return { ok: false, error: "F.U.P. changed in the meantime. Refresh the page and try again." };
    const next = nextFupMonth(p.first_unpaid_premium, p.payment_mode);
    if (!next) return { ok: false, error: "Set the payment mode (Monthly / Quarterly / Half-Yearly / Yearly) before updating F.U.P." };

    const { data: updated, error } = await ctx.supabase
      .from("policies")
      .update({ first_unpaid_premium: next, first_unpaid_premium_source: "Updated by agent (premium paid)" })
      .eq("id", policyId)
      .eq("first_unpaid_premium", p.first_unpaid_premium)
      .select("id");
    if (error) return { ok: false, error: error.message };
    if (!updated?.length) return { ok: false, error: "F.U.P. changed in the meantime. Refresh the page and try again." };

    await ctx.supabase.from("policy_update_history").insert({
      policy_id: policyId,
      customer_id: p.customer_id,
      field_name: "policy.first_unpaid_premium",
      previous_value: p.first_unpaid_premium,
      new_value: next,
      updated_by: ctx.userId,
      update_reason: `Premium marked paid by agent (${p.payment_mode} installment)`,
    });
    await writeAudit(ctx, "policy.premium_marked_paid", "policy", policyId, {
      policy_number: p.policy_number,
      from: p.first_unpaid_premium,
      to: next,
      mode: p.payment_mode,
    });
    revalidatePath(`/policies/${policyId}`);
    revalidatePath("/dues");
    revalidatePath("/dashboard");
    return { ok: true, data: { fup: next } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Marks policies surrendered / FP cheque dishonour / death claim / closed, or clears the mark
 * (status = null → back to the LIC-rule status). Works for one policy or a selection.
 */
export async function setManualStatusAction(ids: string[], status: string | null, note?: string): Promise<ActionResult<{ updated: number }>> {
  const { MANUAL_STATUSES } = await import("@/lib/utils/policy-status");
  if (status !== null && !MANUAL_STATUSES[status]) return { ok: false, error: "Unknown status" };
  const clean = [...new Set(ids)].filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (!clean.length) return { ok: false, error: "Select at least one policy." };
  if (clean.length > 5000) return { ok: false, error: "Too many policies at once (max 5000)." };
  const text = note?.trim().slice(0, 500) || null;
  try {
    const ctx = await requireAdminAction();
    let updated = 0;
    // Small batches keep each write short (no long locks on the live table).
    for (let i = 0; i < clean.length; i += 200) {
      const part = clean.slice(i, i + 200);
      const { data: before } = await ctx.supabase.from("policies").select("id, customer_id, manual_status").in("id", part);
      const changed = (before ?? []).filter((b) => (b.manual_status ?? null) !== status);
      if (!changed.length) continue;
      const { error } = await ctx.supabase
        .from("policies")
        .update({ manual_status: status, manual_status_note: status ? text : null, manual_status_at: status ? new Date().toISOString() : null })
        .in("id", changed.map((b) => b.id));
      if (error) return { ok: false, error: error.message };
      await ctx.supabase.from("policy_update_history").insert(
        changed.map((b) => ({
          policy_id: b.id,
          customer_id: b.customer_id,
          field_name: "policy.manual_status",
          previous_value: b.manual_status,
          new_value: status,
          updated_by: ctx.userId,
          update_reason: status ? `Status marked by agent${text ? `: ${text}` : ""}` : "Status mark removed (back to LIC rules)",
        })),
      );
      updated += changed.length;
    }
    await writeAudit(ctx, "policy.status_marked", "policy", clean.length === 1 ? clean[0] : null, { status, note: text, policies: clean.length, updated });
    revalidatePath("/policies");
    if (clean.length === 1) revalidatePath(`/policies/${clean[0]}`);
    revalidatePath("/dashboard");
    revalidatePath("/dues");
    revalidatePath("/reminders");
    return { ok: true, data: { updated } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Bulk "premium paid" from the Dues page: each ticked policy's F.U.P. moves forward by one
 * installment of its payment mode. `items` carries the F.U.P. the agent saw, so a policy whose
 * F.U.P. changed meanwhile is skipped instead of being moved twice.
 */
export async function bulkMarkPremiumPaidAction(
  items: { id: string; fup: string }[],
): Promise<ActionResult<{ updated: number; skipped: { policy_number: string; reason: string }[] }>> {
  const seen = new Map<string, string>();
  for (const it of items ?? []) {
    if (/^[0-9a-f-]{36}$/.test(it?.id ?? "") && /^\d{4}-\d{2}-01$/.test(it?.fup ?? "")) seen.set(it.id, it.fup);
  }
  if (!seen.size) return { ok: false, error: "Select at least one policy." };
  if (seen.size > 2000) return { ok: false, error: "Too many policies at once (max 2000)." };
  try {
    const ctx = await requireAdminAction();
    const { hasPremiumDue } = await import("@/lib/utils/policy-status");
    const ids = [...seen.keys()];
    let updated = 0;
    const skipped: { policy_number: string; reason: string }[] = [];

    // Small batches keep each write short (no long locks on the live table).
    for (let i = 0; i < ids.length; i += 200) {
      const part = ids.slice(i, i + 200);
      const { data: rows, error: readErr } = await ctx.supabase
        .from("policies")
        .select("id, customer_id, policy_number, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status")
        .in("id", part);
      if (readErr) return { ok: false, error: readErr.message };
      const found = new Set((rows ?? []).map((p) => p.id));
      for (const id of part) if (!found.has(id)) skipped.push({ policy_number: "—", reason: "Policy not found" });

      // Policies sharing the same F.U.P. and mode get the same new F.U.P.: one update per group.
      type Row = NonNullable<typeof rows>[number];
      const groups = new Map<string, { from: string; to: string; mode: string; list: Row[] }>();
      for (const p of rows ?? []) {
        if (!p.first_unpaid_premium) {
          skipped.push({ policy_number: p.policy_number, reason: "No F.U.P." });
          continue;
        }
        if (p.first_unpaid_premium !== seen.get(p.id)) {
          skipped.push({ policy_number: p.policy_number, reason: "F.U.P. changed meanwhile" });
          continue;
        }
        if (!hasPremiumDue(p)) {
          skipped.push({ policy_number: p.policy_number, reason: "No premium due" });
          continue;
        }
        const next = nextFupMonth(p.first_unpaid_premium, p.payment_mode);
        if (!next) {
          skipped.push({ policy_number: p.policy_number, reason: "Payment mode missing" });
          continue;
        }
        const key = `${p.first_unpaid_premium}|${p.payment_mode}`;
        const g = groups.get(key) ?? { from: p.first_unpaid_premium, to: next, mode: p.payment_mode!, list: [] as Row[] };
        g.list.push(p);
        groups.set(key, g);
      }

      for (const g of groups.values()) {
        const { data: done, error } = await ctx.supabase
          .from("policies")
          .update({ first_unpaid_premium: g.to, first_unpaid_premium_source: "Updated by agent (premium paid)" })
          .in("id", g.list.map((p) => p.id))
          .eq("first_unpaid_premium", g.from)
          .select("id");
        if (error) return { ok: false, error: error.message };
        const doneIds = new Set((done ?? []).map((d) => d.id));
        for (const p of g.list) if (!doneIds.has(p.id)) skipped.push({ policy_number: p.policy_number, reason: "F.U.P. changed meanwhile" });
        const moved = g.list.filter((p) => doneIds.has(p.id));
        if (!moved.length) continue;
        await ctx.supabase.from("policy_update_history").insert(
          moved.map((p) => ({
            policy_id: p.id,
            customer_id: p.customer_id,
            field_name: "policy.first_unpaid_premium",
            previous_value: g.from,
            new_value: g.to,
            updated_by: ctx.userId,
            update_reason: `Premium marked paid by agent (${g.mode} installment, bulk)`,
          })),
        );
        updated += moved.length;
      }
    }

    await writeAudit(ctx, "policy.premium_marked_paid_bulk", "policy", ids.length === 1 ? ids[0] : null, {
      policies: ids.length,
      updated,
      skipped: skipped.length,
    });
    revalidatePath("/dues");
    revalidatePath("/dashboard");
    revalidatePath("/policies");
    revalidatePath("/reminders");
    return { ok: true, data: { updated, skipped } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export type BulkFupPreviewRow = {
  id: string;
  policy_number: string;
  name: string;
  mode: string | null;
  fup: string | null;
  next: string | null;
  /** Why this policy will be skipped (null = it will be updated). */
  reason: string | null;
};

/** Fresh data for the Bulk F.U.P. popup: one read per 200 ticked policies, nothing is changed. */
export async function previewBulkFupAction(ids: string[]): Promise<ActionResult<{ rows: BulkFupPreviewRow[] }>> {
  const clean = [...new Set(ids ?? [])].filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (!clean.length) return { ok: false, error: "Select at least one policy." };
  if (clean.length > 2000) return { ok: false, error: "Too many policies at once (max 2000)." };
  try {
    const ctx = await requireAdminAction();
    const { hasPremiumDue } = await import("@/lib/utils/policy-status");
    const parts: string[][] = [];
    for (let i = 0; i < clean.length; i += 200) parts.push(clean.slice(i, i + 200));
    const results = await Promise.all(
      parts.map((part) =>
        ctx.supabase
          .from("policies")
          .select("id, policy_number, policyholder_name, first_unpaid_premium, payment_mode, date_of_commencement, premium_paying_term, maturity_date, policy_status, manual_status")
          .in("id", part),
      ),
    );
    const rows: BulkFupPreviewRow[] = [];
    for (const r of results) {
      if (r.error) return { ok: false, error: r.error.message };
      for (const p of r.data ?? []) {
        const next = nextFupMonth(p.first_unpaid_premium, p.payment_mode);
        const reason = !p.first_unpaid_premium
          ? "No F.U.P."
          : !hasPremiumDue(p)
            ? "No premium due"
            : !next
              ? "Payment mode missing"
              : null;
        rows.push({ id: p.id, policy_number: p.policy_number, name: p.policyholder_name, mode: p.payment_mode, fup: p.first_unpaid_premium, next: reason ? null : next, reason });
      }
    }
    rows.sort((a, b) => a.name.localeCompare(b.name) || a.policy_number.localeCompare(b.policy_number));
    return { ok: true, data: { rows } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
