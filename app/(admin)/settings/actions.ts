"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { sendOtpEmail } from "@/lib/services/mailer";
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

/** Sends a sample OTP email to the signed-in agent to verify SMTP settings. */
export async function sendTestEmailAction(): Promise<ActionResult> {
  try {
    const ctx = await requireAdminAction();
    await sendOtpEmail(ctx.email, ctx.fullName, "123456", 10);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `SMTP error: ${(e as Error).message}` };
  }
}
