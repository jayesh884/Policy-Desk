"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { createServiceClient } from "@/lib/supabase/service";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const input = z.object({
  customerId: z.string().uuid(),
  enabled: z.boolean(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
});

/**
 * Enables or disables portal access. Enabling requires a verified email (the
 * agent confirms it here), a date of birth and at least one linked policy.
 * Disabling revokes all active customer sessions immediately.
 */
export async function setPortalAccessAction(raw: { customerId: string; enabled: boolean; email: string }): Promise<ActionResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success && raw.enabled) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const ctx = await requireAdminAction();
    const { customerId, enabled } = raw;
    if (!z.string().uuid().safeParse(customerId).success) return { ok: false, error: "Invalid customer" };

    const { data: c } = await ctx.supabase
      .from("customers")
      .select("id, full_name, date_of_birth, email, is_active, policies(count)")
      .eq("id", customerId)
      .maybeSingle();
    if (!c) return { ok: false, error: "Customer not found" };

    if (enabled) {
      if (!c.is_active) return { ok: false, error: "The customer is inactive." };
      if (!c.date_of_birth) return { ok: false, error: "Add the customer's date of birth first — it is needed for verification." };
      const count = (c.policies as unknown as { count: number }[])?.[0]?.count ?? 0;
      if (count === 0) return { ok: false, error: "Link at least one policy to this customer first." };
      const email = parsed.data!.email;
      const { error } = await ctx.supabase.from("customers").update({ email, portal_enabled: true }).eq("id", customerId);
      if (error) return { ok: false, error: error.message };
      await writeAudit(ctx, "portal.enabled", "customer", customerId, { email_changed: email !== c.email });
    } else {
      const { error } = await ctx.supabase.from("customers").update({ portal_enabled: false }).eq("id", customerId);
      if (error) return { ok: false, error: error.message };
      await createServiceClient()
        .from("customer_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("customer_id", customerId)
        .is("revoked_at", null);
      await writeAudit(ctx, "portal.disabled", "customer", customerId, {});
    }
    revalidatePath("/portal-access");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
