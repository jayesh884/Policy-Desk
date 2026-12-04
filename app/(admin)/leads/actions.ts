"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { allSections, initialValues, isField, isRepeat, problems, summaryOf, type LeadData, type LeadKind, type Values } from "@/lib/leads/schema";
import { leadToPolicy } from "@/lib/leads/convert";
import { createCustomerWithPolicyAction } from "@/app/(admin)/policies/actions";
import { todayIst } from "@/lib/utils/policy-status";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const ID = /^[0-9a-f-]{36}$/;
const BUCKET = "lead-files";
const MAX_DATA = 900_000; // bytes of JSON per lead (photos are files, not inline)

/** Defaults for every section of a new lead (and seeded rows such as Father / Mother). */
function freshData(kind: LeadKind): LeadData {
  const today = todayIst();
  const data: LeadData = {};
  for (const s of allSections(kind)) data[s.id] = initialValues(s.items, today);
  for (const s of allSections(kind)) {
    for (const i of s.items) {
      if (isRepeat(i) && i.repeat.seed) data[s.id][i.repeat.key] = i.repeat.seed({ kind, data });
    }
  }
  return data;
}

export async function createLeadAction(kind: LeadKind): Promise<ActionResult<{ id: string }>> {
  if (kind !== "ADULT" && kind !== "CHILD") return { ok: false, error: "Choose Adult or Child" };
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase.from("leads").insert({ kind, data: freshData(kind), created_by: ctx.userId }).select("id").single();
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "lead.created", "lead", data.id, { kind });
    revalidatePath("/leads");
    return { ok: true, data: { id: data.id as string } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Auto-save. A lead that no longer passes the checks drops back to Draft. */
export async function saveLeadAction(id: string, data: LeadData): Promise<ActionResult<{ savedAt: string; status: string }>> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "Invalid data" };
  if (JSON.stringify(data).length > MAX_DATA) return { ok: false, error: "This lead is too large to save" };
  try {
    const ctx = await requireAdminAction();
    const { data: cur } = await ctx.supabase.from("leads").select("kind, status").eq("id", id).maybeSingle();
    if (!cur) return { ok: false, error: "Lead not found" };
    const leadCtx = { kind: cur.kind as LeadKind, data };
    const status = cur.status === "CONVERTED" ? "CONVERTED" : cur.status !== "DRAFT" && problems(leadCtx).length ? "DRAFT" : cur.status;
    const savedAt = new Date().toISOString();
    const { error } = await ctx.supabase
      .from("leads")
      .update({ data, ...summaryOf(leadCtx), status, updated_at: savedAt })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: { savedAt, status } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Marks the lead Completed after the same checks the wizard shows. */
export async function completeLeadAction(id: string): Promise<ActionResult<{ missing: number }>> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  try {
    const ctx = await requireAdminAction();
    const { data: lead } = await ctx.supabase.from("leads").select("kind, status, data").eq("id", id).maybeSingle();
    if (!lead) return { ok: false, error: "Lead not found" };
    const missing = problems({ kind: lead.kind as LeadKind, data: lead.data as LeadData });
    if (missing.length) return { ok: false, error: `${missing.length} answer(s) still missing — every required field and Yes/No question must be filled.` };
    if (lead.status === "DRAFT") await ctx.supabase.from("leads").update({ status: "COMPLETED", updated_at: new Date().toISOString() }).eq("id", id);
    await writeAudit(ctx, "lead.completed", "lead", id, {});
    revalidatePath("/leads");
    return { ok: true, data: { missing: 0 } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

async function removeFiles(supabase: Awaited<ReturnType<typeof requireAdminAction>>["supabase"], id: string) {
  const { data: files } = await supabase.storage.from(BUCKET).list(id, { limit: 1000 });
  if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => `${id}/${f.name}`));
}

export async function deleteLeadAction(id: string): Promise<ActionResult> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  try {
    const ctx = await requireAdminAction();
    const { data: lead } = await ctx.supabase.from("leads").select("display_name, kind").eq("id", id).maybeSingle();
    if (!lead) return { ok: false, error: "Lead not found" };
    await removeFiles(ctx.supabase, id);
    const { error } = await ctx.supabase.from("leads").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "lead.deleted", "lead", id, { name: lead.display_name, kind: lead.kind });
    revalidatePath("/leads");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Drops photo / signature values (files belong to the original lead). */
function withoutFiles(data: LeadData, kind: LeadKind): LeadData {
  const out: LeadData = JSON.parse(JSON.stringify(data));
  const strip = (items: ReturnType<typeof allSections>[number]["items"], v: Values) => {
    for (const i of items) {
      if (isRepeat(i)) for (const r of (v[i.repeat.key] ?? []) as Values[]) strip(i.repeat.fields, r);
      else if (isField(i) && (i.type === "photo" || i.type === "signature")) delete v[i.key];
    }
  };
  for (const s of allSections(kind)) if (out[s.id]) strip(s.items, out[s.id]);
  return out;
}

export async function duplicateLeadAction(id: string): Promise<ActionResult<{ id: string }>> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  try {
    const ctx = await requireAdminAction();
    const { data: lead } = await ctx.supabase.from("leads").select("kind, data, display_name, mobile").eq("id", id).maybeSingle();
    if (!lead) return { ok: false, error: "Lead not found" };
    const kind = lead.kind as LeadKind;
    const { data, error } = await ctx.supabase
      .from("leads")
      .insert({ kind, data: withoutFiles(lead.data as LeadData, kind), display_name: lead.display_name, mobile: lead.mobile, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "lead.duplicated", "lead", data.id, { from: id });
    revalidatePath("/leads");
    return { ok: true, data: { id: data.id as string } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Photo / document / signature for a lead (already resized in the browser). */
export async function uploadLeadFileAction(id: string, form: FormData): Promise<ActionResult<{ path: string }>> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file" };
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type];
  if (!ext) return { ok: false, error: "Only JPG, PNG or WebP images" };
  if (file.size > 4 * 1024 * 1024) return { ok: false, error: "Image is larger than 4 MB" };
  try {
    const ctx = await requireAdminAction();
    const path = `${id}/${randomUUID()}.${ext}`;
    const { error } = await ctx.supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) return { ok: false, error: error.message };
    return { ok: true, data: { path } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * Lead → customer + policy once LIC issues the policy. The customer is the life assured
 * (the child on a child lead); an existing profile with the same name + DOB is reused.
 */
export async function convertLeadAction(
  id: string,
  input: { policy_number: string; agency_code: string; date_of_commencement: string; premium_amount: string },
): Promise<ActionResult<{ customerId: string; policyId: string; reused: boolean }>> {
  if (!ID.test(id)) return { ok: false, error: "Invalid lead" };
  try {
    const ctx = await requireAdminAction();
    const { data: lead } = await ctx.supabase.from("leads").select("kind, status, data").eq("id", id).maybeSingle();
    if (!lead) return { ok: false, error: "Lead not found" };
    if (lead.status === "CONVERTED") return { ok: false, error: "This lead is already converted." };
    const mapped = leadToPolicy({ kind: lead.kind as LeadKind, data: lead.data as LeadData }, input);
    const res = await createCustomerWithPolicyAction({ customer: mapped.customer, policy: mapped.policy });
    if (!res.ok) return res;
    const { customerId, policyId, reused } = res.data!;
    // Details the policy form does not take: height / weight / nominee.
    if (Object.keys(mapped.extra).length) await ctx.supabase.from("policies").update(mapped.extra).eq("id", policyId);
    await ctx.supabase
      .from("leads")
      .update({ status: "CONVERTED", customer_id: customerId, policy_id: policyId, converted_at: new Date().toISOString() })
      .eq("id", id);
    await writeAudit(ctx, "lead.converted", "lead", id, { customer_id: customerId, policy_id: policyId, reused });
    revalidatePath("/leads");
    return { ok: true, data: { customerId, policyId, reused } };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
