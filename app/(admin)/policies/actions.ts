"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { policySchema, type PolicyInput } from "@/lib/validations/policy";
import { parsePlanTerm } from "@/lib/utils/normalize";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const TRACKED = [
  "customer_id",
  "policyholder_name",
  "first_unpaid_premium",
  "sum_assured",
  "plan_term_premium_term",
  "date_of_commencement",
  "payment_mode",
  "premium_amount",
  "policy_status",
] as const;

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
    payment_mode: v.payment_mode ?? null,
    premium_amount: v.premium_amount ?? null,
    policy_status: v.policy_status ?? null,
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

/** Manual correction. A reason is mandatory and every changed field is written to history. */
export async function updatePolicyAction(id: string, input: PolicyInput): Promise<ActionResult> {
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!parsed.data.reason || parsed.data.reason.length < 3) return { ok: false, error: "Please give a reason for this correction." };
  try {
    const ctx = await requireAdminAction();
    const { data: before } = await ctx.supabase.from("policies").select("*").eq("id", id).maybeSingle();
    if (!before) return { ok: false, error: "Policy not found" };

    const row = toRow(parsed.data);
    if (row.agency_code !== before.agency_code || row.policy_number !== before.policy_number) {
      return { ok: false, error: "Agency code and policy number cannot be changed. Create a new policy instead." };
    }
    const changed = TRACKED.filter((k) => String(before[k] ?? "") !== String((row as Record<string, unknown>)[k] ?? "") &&
      !(typeof before[k] === "number" && Number(before[k]) === Number((row as Record<string, unknown>)[k])));
    if (changed.length === 0) return { ok: true };

    const { error } = await ctx.supabase.from("policies").update(row).eq("id", id);
    if (error) return { ok: false, error: error.message };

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
    revalidatePath(`/policies/${policyId}`);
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
