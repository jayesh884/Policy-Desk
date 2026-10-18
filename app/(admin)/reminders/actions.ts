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

/**
 * The number was wrong (e.g. not on WhatsApp) and has been corrected: the last reminder for
 * each of these policies' current F.U.P. no longer counts, so it can be sent again.
 */
export async function undoLastReminderAction(items: { policyId: string; fup: string }[]): Promise<ActionResult<{ undone: number }>> {
  const valid = items.filter((i) => z.string().uuid().safeParse(i.policyId).success && /^\d{4}-\d{2}-01$/.test(i.fup)).slice(0, 200);
  if (!valid.length) return { ok: true, data: { undone: 0 } };
  try {
    const ctx = await requireAdminAction();
    let undone = 0;
    for (const i of valid) {
      const { error } = await ctx.supabase.rpc("undo_last_reminder", { p_policy_id: i.policyId, p_fup: i.fup });
      if (error) return { ok: false, error: error.message };
      undone++;
    }
    await writeAudit(ctx, "reminder.undone_number_changed", "policy", valid.length === 1 ? valid[0].policyId : null, { policies: valid.length });
    return { ok: true, data: { undone } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
