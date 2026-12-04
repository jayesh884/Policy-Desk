"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { SHOW_COLUMN, VALUE_KINDS, VALUE_LABEL, type ValueKind } from "@/lib/policy-values";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const uuid = z.string().regex(/^[0-9a-f-]{36}$/, "Invalid id");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date");
const money = z.coerce.number({ invalid_type_error: "Enter an amount" }).min(0, "Amount cannot be negative").max(1e11, "Amount is too large");

const entrySchema = z
  .object({
    policyId: uuid,
    kind: z.enum(VALUE_KINDS),
    amount: money,
    interest_amount: money.nullable().optional(),
    loan_date: isoDate.nullable().optional(),
    as_on: isoDate,
    note: z.string().trim().max(300, "Note is too long").optional(),
  })
  .refine((v) => v.kind !== "LOAN" || !!v.loan_date, { message: "Enter the loan date", path: ["loan_date"] });
export type ValueEntryInput = z.input<typeof entrySchema>;

function rowOf(v: z.output<typeof entrySchema>) {
  const loan = v.kind === "LOAN";
  return {
    amount: v.amount,
    interest_amount: loan ? v.interest_amount ?? null : null,
    loan_date: loan ? v.loan_date ?? null : null,
    as_on: v.as_on,
    note: v.note || null,
  };
}

function refresh(policyId: string) {
  revalidatePath(`/policies/${policyId}`);
  revalidatePath("/portal/policies");
}

/** New value (keeps history) or, with `id`, a correction of an existing entry. */
export async function saveValueEntryAction(input: ValueEntryInput, id?: string): Promise<ActionResult> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;
  try {
    const ctx = await requireAdminAction();
    const row = rowOf(v);
    if (id) {
      if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid id" };
      const { data, error } = await ctx.supabase
        .from("policy_value_entries")
        .update({ ...row, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("policy_id", v.policyId)
        .select("id");
      if (error) return { ok: false, error: error.message };
      if (!data?.length) return { ok: false, error: "Entry not found. Refresh the page and try again." };
      await writeAudit(ctx, "policy.value_corrected", "policy", v.policyId, { kind: v.kind, entry: id, ...row });
    } else {
      const { error } = await ctx.supabase
        .from("policy_value_entries")
        .insert({ ...row, policy_id: v.policyId, kind: v.kind, created_by: ctx.userId });
      if (error) return { ok: false, error: error.message };
      // A new loan figure means the loan is running again.
      if (v.kind === "LOAN") await ctx.supabase.from("policies").update({ loan_closed_on: null }).eq("id", v.policyId);
      await writeAudit(ctx, "policy.value_added", "policy", v.policyId, { kind: v.kind, ...row });
    }
    refresh(v.policyId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function deleteValueEntryAction(id: string, policyId: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || !uuid.safeParse(policyId).success) return { ok: false, error: "Invalid id" };
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase
      .from("policy_value_entries")
      .delete()
      .eq("id", id)
      .eq("policy_id", policyId)
      .select("kind, amount, interest_amount, loan_date, as_on");
    if (error) return { ok: false, error: error.message };
    if (!data?.length) return { ok: false, error: "Entry not found. Refresh the page and try again." };
    await writeAudit(ctx, "policy.value_deleted", "policy", policyId, { entry: id, ...data[0] });
    refresh(policyId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Shows / hides one kind for the customer (portal and their own statement). */
export async function setValueVisibilityAction(policyId: string, kind: ValueKind, on: boolean): Promise<ActionResult> {
  if (!uuid.safeParse(policyId).success || !VALUE_KINDS.includes(kind)) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("policies").update({ [SHOW_COLUMN[kind]]: on }).eq("id", policyId);
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "policy.value_visibility", "policy", policyId, { kind, label: VALUE_LABEL[kind], shown_to_customer: on });
    refresh(policyId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Marks the loan repaid (hidden from the customer, history kept) or reopens it (`closedOn` null). */
export async function setLoanClosedAction(policyId: string, closedOn: string | null): Promise<ActionResult> {
  if (!uuid.safeParse(policyId).success) return { ok: false, error: "Invalid id" };
  if (closedOn !== null && !isoDate.safeParse(closedOn).success) return { ok: false, error: "Enter a valid date" };
  try {
    const ctx = await requireAdminAction();
    const { error } = await ctx.supabase.from("policies").update({ loan_closed_on: closedOn }).eq("id", policyId);
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, closedOn ? "policy.loan_closed" : "policy.loan_reopened", "policy", policyId, { closed_on: closedOn });
    refresh(policyId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Height / weight as on the LIC record (needed for revivals). Changes go to the policy history. */
export async function setHeightWeightAction(policyId: string, height: string, weight: string): Promise<ActionResult> {
  if (!uuid.safeParse(policyId).success) return { ok: false, error: "Invalid id" };
  const parse = (v: string, min: number, max: number, label: string): number | null | string => {
    if (!v.trim()) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > min && n < max ? Math.round(n * 10) / 10 : `Enter a valid ${label}`;
  };
  const h = parse(height, 30, 260, "height in cm");
  const w = parse(weight, 1, 400, "weight in kg");
  if (typeof h === "string") return { ok: false, error: h };
  if (typeof w === "string") return { ok: false, error: w };
  try {
    const ctx = await requireAdminAction();
    const { data: before } = await ctx.supabase.from("policies").select("customer_id, height_cm, weight_kg").eq("id", policyId).maybeSingle();
    if (!before) return { ok: false, error: "Policy not found" };
    const changes = (
      [
        ["height_cm", before.height_cm, h],
        ["weight_kg", before.weight_kg, w],
      ] as const
    ).filter(([, a, b]) => (a === null ? null : Number(a)) !== b);
    if (!changes.length) return { ok: true };
    const { error } = await ctx.supabase.from("policies").update({ height_cm: h, weight_kg: w }).eq("id", policyId);
    if (error) return { ok: false, error: error.message };
    await ctx.supabase.from("policy_update_history").insert(
      changes.map(([k, a, b]) => ({
        policy_id: policyId,
        customer_id: before.customer_id,
        field_name: `policy.${k}`,
        previous_value: a === null ? null : String(a),
        new_value: b === null ? null : String(b),
        updated_by: ctx.userId,
        update_reason: "Height / weight updated by agent (LIC record)",
      })),
    );
    await writeAudit(ctx, "policy.height_weight", "policy", policyId, { height_cm: h, weight_kg: w });
    revalidatePath(`/policies/${policyId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
