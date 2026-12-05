"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { customerSchema, type CustomerInput } from "@/lib/validations/customer";
import { nameKey } from "@/lib/utils/normalize";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export async function createCustomerAction(input: CustomerInput): Promise<ActionResult<{ id: string }>> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const ctx = await requireAdminAction();
    const v = parsed.data;
    const { data, error } = await ctx.supabase
      .from("customers")
      .insert({ ...v, name_key: nameKey(v.full_name) })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "customer.created", "customer", data.id, { full_name: v.full_name });
    revalidatePath("/customers");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateCustomerAction(id: string, input: CustomerInput): Promise<ActionResult> {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const ctx = await requireAdminAction();
    const { data: before } = await ctx.supabase
      .from("customers")
      .select("full_name, date_of_birth, mobile_number, email, address, is_active")
      .eq("id", id)
      .single();
    if (!before) return { ok: false, error: "Customer not found" };

    const v = parsed.data;
    const { error } = await ctx.supabase
      .from("customers")
      .update({ ...v, name_key: nameKey(v.full_name) })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };

    const changes: Record<string, { old: unknown; new: unknown }> = {};
    for (const k of Object.keys(before) as (keyof typeof before)[]) {
      if ((before[k] ?? null) !== ((v as Record<string, unknown>)[k] ?? null)) changes[k] = { old: before[k], new: (v as Record<string, unknown>)[k] };
    }
    if (Object.keys(changes).length) {
      // Field-level history for every policy of this customer.
      const { data: pols } = await ctx.supabase.from("policies").select("id").eq("customer_id", id);
      const rows = (pols ?? []).flatMap((p) =>
        Object.entries(changes)
          .filter(([k]) => ["full_name", "date_of_birth", "mobile_number", "address", "email"].includes(k))
          .map(([k, c]) => ({
            policy_id: p.id,
            customer_id: id,
            field_name: `customer.${k}`,
            previous_value: c.old === null ? null : String(c.old),
            new_value: c.new === null ? null : String(c.new),
            updated_by: ctx.userId,
            update_reason: "Manual customer edit",
          })),
      );
      if (rows.length) await ctx.supabase.from("policy_update_history").insert(rows);
      await writeAudit(ctx, "customer.updated", "customer", id, { changes });
    }
    revalidatePath(`/customers/${id}`);
    revalidatePath("/customers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Moves policies from one customer profile into another (merge duplicates), then deactivates the source. */
export async function mergeCustomerAction(sourceId: string, targetId: string): Promise<ActionResult> {
  if (sourceId === targetId) return { ok: false, error: "Choose a different customer" };
  try {
    const ctx = await requireAdminAction();
    const { data: pols, error: pErr } = await ctx.supabase.from("policies").select("id").eq("customer_id", sourceId);
    if (pErr) return { ok: false, error: pErr.message };
    const { data: target } = await ctx.supabase.from("customers").select("id").eq("id", targetId).maybeSingle();
    if (!target) return { ok: false, error: "Target customer not found" };

    const { error } = await ctx.supabase.from("policies").update({ customer_id: targetId }).eq("customer_id", sourceId);
    if (error) return { ok: false, error: error.message };
    // Family links follow the merge: members of the source join the target; the target inherits the source's family.
    const { data: srcRow } = await ctx.supabase.from("customers").select("family_head_id").eq("id", sourceId).maybeSingle();
    await ctx.supabase.from("customers").update({ family_head_id: targetId }).eq("family_head_id", sourceId).neq("id", targetId);
    const { data: tgtRow } = await ctx.supabase.from("customers").select("family_head_id").eq("id", targetId).maybeSingle();
    if (!tgtRow?.family_head_id && srcRow?.family_head_id && srcRow.family_head_id !== targetId) {
      await ctx.supabase.from("customers").update({ family_head_id: srcRow.family_head_id }).eq("id", targetId);
    }
    await ctx.supabase.from("customers").update({ is_active: false, portal_enabled: false, family_head_id: null }).eq("id", sourceId);
    if (pols?.length) {
      await ctx.supabase.from("policy_update_history").insert(
        pols.map((p) => ({
          policy_id: p.id,
          customer_id: targetId,
          field_name: "policy.customer_id",
          previous_value: sourceId,
          new_value: targetId,
          updated_by: ctx.userId,
          update_reason: "Customer profiles merged",
        })),
      );
    }
    await writeAudit(ctx, "customer.merged", "customer", targetId, { from: sourceId, policies: pols?.length ?? 0 });
    revalidatePath("/customers");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* ───────────────────────────── Families ─────────────────────────────
 * Each person keeps their own profile; members point at the family head (customers.family_head_id).
 */

export interface FamilyPolicyHit {
  id: string;
  policy_number: string;
  policyholder_name: string;
  customer_id: string | null;
  customer_name: string | null;
  date_of_birth: string | null;
  family_head_id: string | null;
}

/** Policies by number or name, for picking several at once into a family. */
export async function searchPoliciesForFamilyAction(q: string): Promise<FamilyPolicyHit[]> {
  const ctx = await requireAdminAction();
  const term = q.replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (term.length < 2) return [];
  const cols = "id, policy_number, policyholder_name, customer_id, customers(full_name, date_of_birth, family_head_id)";
  const { data } = /^\d+$/.test(term)
    ? await ctx.supabase.from("policies").select(cols).ilike("policy_number", `%${term}%`).limit(25)
    : await ctx.supabase.from("policies").select(cols).ilike("policyholder_name", `%${term}%`).order("policyholder_name").limit(25);
  return (data ?? []).map((p) => {
    const c = p.customers as unknown as { full_name: string; date_of_birth: string | null; family_head_id: string | null } | null;
    return {
      id: p.id,
      policy_number: p.policy_number,
      policyholder_name: p.policyholder_name,
      customer_id: p.customer_id,
      customer_name: c?.full_name ?? null,
      date_of_birth: c?.date_of_birth ?? null,
      family_head_id: c?.family_head_id ?? null,
    };
  });
}

function refreshFamily(ids: string[]) {
  revalidatePath("/customers");
  for (const id of ids) revalidatePath(`/customers/${id}`);
}

/**
 * Adds the owners of the selected policies to this customer's family. If this customer is
 * itself a member, the policies join the same family (under its head). A selected owner who
 * heads another family brings that family along.
 */
export async function addPoliciesToFamilyAction(customerId: string, policyIds: string[]): Promise<ActionResult<{ added: number; skipped: string[] }>> {
  if (!policyIds.length || policyIds.length > 100) return { ok: false, error: "Select 1–100 policies" };
  try {
    const ctx = await requireAdminAction();
    const { data: me } = await ctx.supabase.from("customers").select("id, family_head_id").eq("id", customerId).maybeSingle();
    if (!me) return { ok: false, error: "Customer not found" };
    const root = (me.family_head_id as string | null) ?? me.id;

    const { data: pols } = await ctx.supabase.from("policies").select("id, policy_number, customer_id").in("id", policyIds);
    const skipped = (pols ?? []).filter((p) => !p.customer_id).map((p) => p.policy_number as string);
    const members = [...new Set((pols ?? []).map((p) => p.customer_id as string | null).filter((id): id is string => !!id && id !== root))];
    if (!members.length) return { ok: false, error: skipped.length ? `Policies ${skipped.join(", ")} are not linked to a customer yet.` : "These policies already belong to this family." };

    // Members' own families move under this head.
    await ctx.supabase.from("customers").update({ family_head_id: root }).in("family_head_id", members);
    await ctx.supabase.from("customers").update({ family_head_id: root }).in("id", members);
    await writeAudit(ctx, "family.members_added", "customer", root, { members, policies: policyIds.length });
    refreshFamily([root, customerId, ...members]);
    return { ok: true, data: { added: members.length, skipped } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Makes this customer the head of the family they belong to. */
export async function makeFamilyHeadAction(customerId: string): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const { data: me } = await ctx.supabase.from("customers").select("id, family_head_id").eq("id", customerId).maybeSingle();
    if (!me) return { ok: false, error: "Customer not found" };
    const oldHead = me.family_head_id as string | null;
    if (!oldHead) return { ok: true }; // already the head
    await ctx.supabase.from("customers").update({ family_head_id: null }).eq("id", customerId);
    await ctx.supabase.from("customers").update({ family_head_id: customerId }).eq("family_head_id", oldHead).neq("id", customerId);
    await ctx.supabase.from("customers").update({ family_head_id: customerId }).eq("id", oldHead);
    await writeAudit(ctx, "family.head_changed", "customer", customerId, { previous_head: oldHead });
    refreshFamily([customerId, oldHead]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Takes a member out of the family (their profile and policies are unchanged). */
export async function removeFromFamilyAction(customerId: string): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    const { data: me } = await ctx.supabase.from("customers").select("id, family_head_id").eq("id", customerId).maybeSingle();
    if (!me) return { ok: false, error: "Customer not found" };
    if (!me.family_head_id) {
      const { count } = await ctx.supabase.from("customers").select("id", { count: "exact", head: true }).eq("family_head_id", customerId);
      if (count) return { ok: false, error: "This is the family head. Mark another member as head first." };
      return { ok: true };
    }
    await ctx.supabase.from("customers").update({ family_head_id: null }).eq("id", customerId);
    await writeAudit(ctx, "family.member_removed", "customer", customerId, { head: me.family_head_id });
    refreshFamily([customerId, me.family_head_id as string]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Lightweight lookup for customer pickers. */
export async function searchCustomersAction(q: string): Promise<{ id: string; full_name: string; date_of_birth: string | null; mobile_number: string | null }[]> {
  const ctx = await requireAdminAction();
  const term = q.replace(/[^A-Za-z0-9 ]/g, " ").trim().slice(0, 60);
  if (term.length < 2) return [];
  const query = ctx.supabase
    .from("customers")
    .select("id, full_name, date_of_birth, mobile_number, email")
    .eq("is_active", true)
    .limit(10);
  const { data } = /^\d+$/.test(term)
    ? await query.ilike("mobile_number", `%${term}%`)
    : await query.ilike("full_name", `%${term}%`);
  return data ?? [];
}
