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
    // A changed email must be re-confirmed by the agent before portal OTPs go to it.
    const emailChanged = (before.email ?? null) !== (v.email ?? null);
    const { error } = await ctx.supabase
      .from("customers")
      .update({ ...v, name_key: nameKey(v.full_name), ...(emailChanged ? { portal_enabled: false } : {}) })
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
      await writeAudit(ctx, "customer.updated", "customer", id, { changes, portal_disabled: emailChanged });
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
    await ctx.supabase.from("customers").update({ is_active: false, portal_enabled: false }).eq("id", sourceId);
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

/** Lightweight lookup for customer pickers. */
export async function searchCustomersAction(q: string): Promise<{ id: string; full_name: string; date_of_birth: string | null; mobile_number: string | null }[]> {
  const ctx = await requireAdminAction();
  const term = q.replace(/[^A-Za-z0-9 ]/g, " ").trim().slice(0, 60);
  if (term.length < 2) return [];
  const query = ctx.supabase
    .from("customers")
    .select("id, full_name, date_of_birth, mobile_number")
    .eq("is_active", true)
    .limit(10);
  const { data } = /^\d+$/.test(term)
    ? await query.ilike("mobile_number", `%${term}%`)
    : await query.ilike("full_name", `%${term}%`);
  return data ?? [];
}
