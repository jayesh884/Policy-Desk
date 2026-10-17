"use server";

import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import type { ActionResult } from "@/app/(admin)/customers/actions";

/** Records that a WhatsApp reminder was sent for this policy's current F.U.P. */
export async function markReminderSentAction(policyId: string, fup: string): Promise<ActionResult<{ sentAt: string }>> {
  if (!z.string().uuid().safeParse(policyId).success || !/^\d{4}-\d{2}-01$/.test(fup)) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase.rpc("mark_reminder_sent", { p_policy_id: policyId, p_fup: fup });
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "reminder.whatsapp_sent", "policy", policyId, { fup });
    return { ok: true, data: { sentAt: data as string } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
