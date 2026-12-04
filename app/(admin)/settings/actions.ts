"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { normalizeAgencyCode } from "@/lib/utils/normalize";
import type { ActionResult } from "@/app/(admin)/customers/actions";

export async function saveAgencyCodeAction(raw: { code: string; label: string; is_active: boolean }): Promise<ActionResult> {
  const code = normalizeAgencyCode(raw.code);
  if (!code) return { ok: false, error: "Enter a valid agency code, e.g. 0247287J" };
  const label = String(raw.label ?? "").trim().slice(0, 80);
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("agency_codes").upsert({ code, label, is_active: !!raw.is_active }, { onConflict: "code" });
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "settings.agency_code", null, null, { code, label, is_active: !!raw.is_active });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function updateProfileAction(fullName: string): Promise<ActionResult> {
  const name = fullName.trim().slice(0, 100);
  if (name.length < 2) return { ok: false, error: "Enter your name" };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("admin_users").update({ full_name: name }).eq("user_id", ctx.userId);
    if (error) return { ok: false, error: "Profile could not be updated" };
    await writeAudit(ctx, "admin.profile_updated", null, null, { full_name: name });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");

export async function changePasswordAction(password: string): Promise<ActionResult> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data });
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "admin.password_changed", null, null, {});
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Agent details printed on lead PDFs (single row). */
export async function saveAgentSettingsAction(raw: {
  agent_name: string;
  agent_code: string;
  branch: string;
  licence_no: string;
  licence_expiry: string;
  mobile: string;
}): Promise<ActionResult> {
  const t = (v: string, max: number) => (v ?? "").trim().slice(0, max) || null;
  const mobile = (raw.mobile ?? "").replace(/\D/g, "");
  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) return { ok: false, error: "Enter a valid 10-digit mobile number" };
  if (raw.licence_expiry && !/^\d{4}-\d{2}-\d{2}$/.test(raw.licence_expiry)) return { ok: false, error: "Enter a valid licence expiry date" };
  try {
    const ctx = await requireAdminAction();
    const row = {
      id: true,
      agent_name: t(raw.agent_name, 120),
      agent_code: t(raw.agent_code, 30)?.toUpperCase() ?? null,
      branch: t(raw.branch, 120),
      licence_no: t(raw.licence_no, 40)?.toUpperCase() ?? null,
      licence_expiry: raw.licence_expiry || null,
      mobile: mobile || null,
      updated_at: new Date().toISOString(),
      updated_by: ctx.userId,
    };
    const { error } = await ctx.supabase.from("agent_settings").upsert(row, { onConflict: "id" });
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "settings.agent_details", "settings", null, { agent_code: row.agent_code, branch: row.branch });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
