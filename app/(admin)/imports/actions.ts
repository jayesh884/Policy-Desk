"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAction } from "@/lib/auth/admin";
import { refreshBatchCounts, stageImport, type StageResult } from "@/lib/services/imports";
import { writeAudit } from "@/lib/services/audit";
import type { ImportType } from "@/lib/importers/types";
import type { ActionResult } from "@/app/(admin)/customers/actions";

const TYPES: ImportType[] = ["EXCEL_MASTER", "PREMIUM_DUE_LIST", "COMMISSION_BILL"];
const uuid = z.string().uuid();

export async function uploadImportAction(formData: FormData): Promise<StageResult> {
  const type = formData.get("type") as ImportType;
  const file = formData.get("file");
  if (!TYPES.includes(type)) return { ok: false, error: "Unknown import type" };
  if (!(file instanceof File)) return { ok: false, error: "Choose a file to upload" };
  try {
    const ctx = await requireAdminAction();
    const res = await stageImport(ctx, type, file);
    if (res.ok) revalidatePath("/imports");
    return res;
  } catch (e) {
    console.error("stageImport failed", e);
    return { ok: false, error: (e as Error).message || "The file could not be processed." };
  }
}

async function assertStaged(ctx: Awaited<ReturnType<typeof requireAdminAction>>, batchId: string) {
  const { data } = await ctx.supabase.from("import_batches").select("status").eq("id", batchId).maybeSingle();
  if (!data) throw new Error("Import not found");
  if (data.status !== "STAGED") throw new Error("This import is no longer open for review");
}

/** Approve or skip individual staged records. Invalid / duplicate rows can never be approved. */
export async function setDecisionAction(batchId: string, recordIds: string[], decision: "APPROVED" | "REJECTED" | "PENDING"): Promise<ActionResult> {
  if (!uuid.safeParse(batchId).success || !recordIds.every((r) => uuid.safeParse(r).success) || recordIds.length > 1000) {
    return { ok: false, error: "Invalid request" };
  }
  try {
    const ctx = await requireAdminAction();
    await assertStaged(ctx, batchId);
    if (decision === "APPROVED") {
      const { data: blocked } = await ctx.supabase
        .from("import_staging_records")
        .select("row_number, classification, validation_errors, action")
        .eq("batch_id", batchId)
        .in("id", recordIds);
      const bad = (blocked ?? []).filter(
        (r) =>
          (r.validation_errors as string[]).length > 0 ||
          r.classification === "DUPLICATE" ||
          r.classification === "INVALID" ||
          (r.action === "NONE" && r.classification === "MANUAL_REVIEW"),
      );
      if (bad.length) return { ok: false, error: `Rows ${bad.map((b) => b.row_number).join(", ")} cannot be approved.` };
    }
    const { error } = await ctx.supabase
      .from("import_staging_records")
      .update({ decision, decided_by: ctx.userId, decided_at: new Date().toISOString() })
      .eq("batch_id", batchId)
      .in("id", recordIds);
    if (error) return { ok: false, error: error.message };
    await writeAudit(ctx, "import.decision", "import_batch", batchId, { decision, records: recordIds.length });
    await refreshBatchCounts(ctx, batchId);
    revalidatePath(`/imports/${batchId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Bulk decision for every pending record of one classification (e.g. approve all new policies). */
export async function bulkDecisionAction(batchId: string, classification: string, decision: "APPROVED" | "REJECTED"): Promise<ActionResult> {
  if (!uuid.safeParse(batchId).success) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    await assertStaged(ctx, batchId);
    let q = ctx.supabase
      .from("import_staging_records")
      .update({ decision, decided_by: ctx.userId, decided_at: new Date().toISOString() })
      .eq("batch_id", batchId)
      .eq("classification", classification)
      .eq("validation_errors", "[]");
    if (decision === "APPROVED") q = q.not("classification", "in", "(INVALID,DUPLICATE)").neq("action", "NONE");
    const { error } = await q;
    if (error) return { ok: false, error: error.message };
    await refreshBatchCounts(ctx, batchId);
    await writeAudit(ctx, "import.bulk_decision", "import_batch", batchId, { classification, decision });
    revalidatePath(`/imports/${batchId}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function applyImportAction(batchId: string): Promise<ActionResult<Record<string, number>>> {
  if (!uuid.safeParse(batchId).success) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase.rpc("apply_import_batch", { p_batch_id: batchId });
    if (error) return { ok: false, error: error.message };
    revalidatePath(`/imports/${batchId}`);
    revalidatePath("/imports");
    revalidatePath("/dashboard");
    revalidatePath("/policies");
    return { ok: true, data: data as Record<string, number> };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function discardImportAction(batchId: string): Promise<ActionResult> {
  if (!uuid.safeParse(batchId).success) return { ok: false, error: "Invalid request" };
  try {
    const ctx = await requireAdminAction();
    const { data, error } = await ctx.supabase
      .from("import_batches")
      .update({ status: "DISCARDED", discarded_at: new Date().toISOString() })
      .eq("id", batchId)
      .eq("status", "STAGED")
      .select("original_filename")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "Only imports awaiting review can be discarded" };
    await writeAudit(ctx, "import.discarded", "import_batch", batchId, { filename: data.original_filename });
    revalidatePath(`/imports/${batchId}`);
    revalidatePath("/imports");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
