"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { createServiceClient } from "@/lib/supabase/service";
import type { ActionResult } from "@/app/(admin)/customers/actions";

/**
 * Turns portal access on/off for one customer. Customers sign in with policy
 * number + date of birth, so a DOB and at least one linked policy are required.
 * Turning access off signs the customer out immediately.
 */
export async function setPortalAccessAction(customerId: string, enabled: boolean): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(customerId).success) return { ok: false, error: "Invalid customer" };
  try {
    const ctx = await requireAdminAction();
    const { data: c } = await ctx.supabase
      .from("customers")
      .select("id, date_of_birth, is_active, policies(count)")
      .eq("id", customerId)
      .maybeSingle();
    if (!c) return { ok: false, error: "Customer not found" };

    if (enabled) {
      if (!c.is_active) return { ok: false, error: "The customer is inactive." };
      if (!c.date_of_birth) return { ok: false, error: "Add the customer's date of birth first — it is used to sign in." };
      if (((c.policies as unknown as { count: number }[])?.[0]?.count ?? 0) === 0) {
        return { ok: false, error: "Link at least one policy to this customer first." };
      }
    }
    const { error } = await ctx.supabase.from("customers").update({ portal_enabled: enabled }).eq("id", customerId);
    if (error) return { ok: false, error: error.message };
    if (!enabled) {
      await createServiceClient()
        .from("customer_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("customer_id", customerId)
        .is("revoked_at", null);
    }
    await writeAudit(ctx, enabled ? "portal.enabled" : "portal.disabled", "customer", customerId, {});
    revalidatePath("/portal-access");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Enables portal access for every active customer that has a DOB and at least one policy. */
export async function enableAllPortalAccessAction(): Promise<ActionResult<{ count: number }>> {
  try {
    const ctx = await requireAdminAction();
    const { data: eligible, error: qErr } = await ctx.supabase
      .from("customers")
      .select("id, policies!inner(id)")
      .eq("is_active", true)
      .eq("portal_enabled", false)
      .not("date_of_birth", "is", null)
      .limit(5000);
    if (qErr) return { ok: false, error: qErr.message };
    const ids = [...new Set((eligible ?? []).map((c) => c.id as string))];
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await ctx.supabase.from("customers").update({ portal_enabled: true }).in("id", ids.slice(i, i + 200));
      if (error) return { ok: false, error: error.message };
    }
    await writeAudit(ctx, "portal.bulk_enabled", null, null, { customers: ids.length });
    revalidatePath("/portal-access");
    return { ok: true, data: { count: ids.length } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
