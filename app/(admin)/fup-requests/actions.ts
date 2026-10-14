"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { formatMonth } from "@/lib/utils/format";
import type { ActionResult } from "@/app/(admin)/customers/actions";

function refresh(policyId?: string) {
  revalidatePath("/fup-requests");
  revalidatePath("/dashboard");
  revalidatePath("/dues");
  if (policyId) revalidatePath(`/policies/${policyId}`);
}

/** Approve a customer's payment report: F.U.P. moves to the requested month, with history. */
export async function approveFupRequestAction(requestId: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(requestId).success) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    const { data: r } = await ctx.supabase.from("fup_update_requests").select("*").eq("id", requestId).maybeSingle();
    if (!r) return { ok: false, error: "Request not found" };
    if (r.status !== "PENDING") return { ok: false, error: "This request was already decided." };

    const { data: p } = await ctx.supabase
      .from("policies")
      .select("id, customer_id, policy_number, first_unpaid_premium")
      .eq("id", r.policy_id)
      .maybeSingle();
    if (!p) return { ok: false, error: "Policy not found" };
    if (p.first_unpaid_premium !== r.from_fup) {
      return {
        ok: false,
        error: `F.U.P. is now ${formatMonth(p.first_unpaid_premium)} (customer reported from ${formatMonth(r.from_fup)}). It may already be updated by a due list — reject this request if so.`,
      };
    }

    const { data: updated, error } = await ctx.supabase
      .from("policies")
      .update({ first_unpaid_premium: r.to_fup, first_unpaid_premium_source: "Customer-reported payment, confirmed by agent" })
      .eq("id", p.id)
      .eq("first_unpaid_premium", r.from_fup)
      .select("id");
    if (error) return { ok: false, error: error.message };
    if (!updated?.length) return { ok: false, error: "F.U.P. changed in the meantime. Refresh and try again." };

    await ctx.supabase
      .from("fup_update_requests")
      .update({ status: "APPROVED", decided_by: ctx.userId })
      .eq("id", requestId);
    await ctx.supabase.from("policy_update_history").insert({
      policy_id: p.id,
      customer_id: p.customer_id,
      field_name: "policy.first_unpaid_premium",
      previous_value: r.from_fup,
      new_value: r.to_fup,
      updated_by: ctx.userId,
      update_reason: `Customer-reported payment confirmed by agent${r.payment_date ? ` (paid ${r.payment_date})` : ""}${r.note ? ` — ${r.note}` : ""}`,
    });
    await writeAudit(ctx, "fup_request.approved", "policy", p.id, { policy_number: p.policy_number, from: r.from_fup, to: r.to_fup });
    refresh(p.id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function rejectFupRequestAction(requestId: string, reason: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(requestId).success) return { ok: false, error: "Invalid request" };
  const note = reason.trim().slice(0, 300);
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase
      .from("fup_update_requests")
      .update({ status: "REJECTED", decided_by: ctx.userId, decision_note: note || null })
      .eq("id", requestId)
      .eq("status", "PENDING")
      .select("policy_id")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "This request was already decided." };
    await writeAudit(ctx, "fup_request.rejected", "policy", data.policy_id, { reason: note });
    refresh(data.policy_id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
