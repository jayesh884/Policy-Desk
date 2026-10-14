import "server-only";
import { createHash } from "node:crypto";
import type { AdminContext } from "@/lib/auth/admin";
import { parseExcelMasterFile } from "@/lib/importers/excel-master";
import { contentTypeFor, safeStorageName, validateUpload } from "@/lib/importers/file-validation";
import { extractPdfLines } from "@/lib/importers/pdf-text";
import { parseCommissionBillText } from "@/lib/importers/commission-bill";
import { parsePremiumDueListText } from "@/lib/importers/premium-due-list";
import type { FileIssue, ImportType, ParsedFile } from "@/lib/importers/types";
import {
  policyKey,
  reconcile,
  type ExistingCustomer,
  type ExistingPolicy,
  type Snapshot,
} from "@/lib/services/reconcile";
import { writeAudit } from "@/lib/services/audit";

export type StageResult =
  | { ok: true; batchId: string }
  | { ok: false; error: string; issues?: FileIssue[]; existingBatchId?: string };

const POLICY_COLUMNS =
  "id, customer_id, agency_code, policy_number, policyholder_name, first_unpaid_premium, first_unpaid_premium_source, sum_assured, plan_term_premium_term, plan_number, policy_term, premium_paying_term, date_of_commencement, payment_mode, premium_amount, due_list_month, due_list_flag, due_list_installments, due_list_total_premium, maturity_date, policy_status";

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function parseFile(type: ImportType, buffer: ArrayBuffer, filename: string): Promise<ParsedFile<unknown>> {
  if (type === "EXCEL_MASTER") return parseExcelMasterFile(buffer, filename);
  let pages;
  try {
    // pdf.js transfers (detaches) the buffer it is given; keep the original intact for storage upload.
    pages = await extractPdfLines(buffer.slice(0));
  } catch {
    return {
      importType: type,
      agencyCode: null,
      reportingPeriod: null,
      batchLabel: null,
      sourceDocumentId: null,
      rows: [],
      issues: [{ level: "error", message: "The PDF could not be read. It may be damaged or password protected." }],
      meta: {},
    };
  }
  const text = pages.reduce((n, p) => n + p.lines.length, 0);
  if (text === 0) {
    return {
      importType: type,
      agencyCode: null,
      reportingPeriod: null,
      batchLabel: null,
      sourceDocumentId: null,
      rows: [],
      issues: [{ level: "error", message: "No text was found in the PDF. Scanned images are not supported; upload the original PDF from LIC." }],
      meta: {},
    };
  }
  return type === "PREMIUM_DUE_LIST" ? parsePremiumDueListText(pages) : parseCommissionBillText(pages);
}

async function loadSnapshot(ctx: AdminContext, file: ParsedFile<unknown>): Promise<Snapshot> {
  const { supabase } = ctx;
  const values = file.rows.map((r) => r.value).filter(Boolean) as Array<{ policy_number: string; name_key?: string }>;
  const policyNumbers = [...new Set(values.map((v) => v.policy_number))];

  const policies = new Map<string, ExistingPolicy>();
  const policyNumberAgencies = new Map<string, string[]>();
  for (const part of chunk(policyNumbers, 200)) {
    const { data, error } = await supabase.from("policies").select(POLICY_COLUMNS).in("policy_number", part);
    if (error) throw new Error(`Could not load policies: ${error.message}`);
    for (const p of (data ?? []) as ExistingPolicy[]) {
      policies.set(policyKey(p.agency_code, p.policy_number), p);
      policyNumberAgencies.set(p.policy_number, [...(policyNumberAgencies.get(p.policy_number) ?? []), p.agency_code]);
    }
  }

  const customers = new Map<string, ExistingCustomer>();
  const customersByNameDob = new Map<string, ExistingCustomer>();
  const customerIds = [...new Set([...policies.values()].map((p) => p.customer_id).filter(Boolean))] as string[];
  const nameKeys = [...new Set(values.map((v) => v.name_key).filter(Boolean))] as string[];
  const addCustomers = (rows: ExistingCustomer[]) => {
    for (const c of rows) {
      customers.set(c.id, c);
      if (c.date_of_birth && !customersByNameDob.has(`${c.name_key}|${c.date_of_birth}`)) {
        customersByNameDob.set(`${c.name_key}|${c.date_of_birth}`, c);
      }
    }
  };
  const customerCols = "id, full_name, name_key, date_of_birth, mobile_number, address";
  for (const part of chunk(customerIds, 200)) {
    const { data, error } = await supabase.from("customers").select(customerCols).in("id", part);
    if (error) throw new Error(`Could not load customers: ${error.message}`);
    addCustomers((data ?? []) as ExistingCustomer[]);
  }
  if (file.importType === "EXCEL_MASTER") {
    for (const part of chunk(nameKeys, 100)) {
      const { data, error } = await supabase
        .from("customers")
        .select(customerCols)
        .in("name_key", part)
        .order("created_at", { ascending: true });
      if (error) throw new Error(`Could not load customers: ${error.message}`);
      addCustomers((data ?? []) as ExistingCustomer[]);
    }
  }

  const commissionKeys = new Set<string>();
  if (file.importType === "COMMISSION_BILL" && file.agencyCode && file.reportingPeriod && file.batchLabel) {
    const { data, error } = await supabase
      .from("commission_entries")
      .select("agency_code, policy_number, due_date")
      .eq("agency_code", file.agencyCode)
      .eq("reporting_period", file.reportingPeriod)
      .eq("batch_label", file.batchLabel);
    if (error) throw new Error(`Could not load commission entries: ${error.message}`);
    for (const e of data ?? []) {
      commissionKeys.add(`${e.agency_code}|${e.policy_number}|${e.due_date}|${file.reportingPeriod}|${file.batchLabel}`);
    }
  }

  return { policies, policyNumberAgencies, customers, customersByNameDob, commissionKeys };
}

/** Parses, reconciles and stages an uploaded file. Nothing is applied to policies here. */
export async function stageImport(ctx: AdminContext, type: ImportType, file: File): Promise<StageResult> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const invalid = validateUpload(type, file.name, bytes);
  if (invalid) return { ok: false, error: invalid };

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const { supabase } = ctx;

  const { data: existing } = await supabase
    .from("import_batches")
    .select("id, status")
    .eq("import_type", type)
    .eq("file_sha256", sha256)
    .neq("status", "DISCARDED")
    .maybeSingle();
  if (existing) {
    return {
      ok: false,
      error:
        existing.status === "APPLIED"
          ? "This exact file has already been imported and applied."
          : "This exact file is already staged and waiting for review.",
      existingBatchId: existing.id,
    };
  }

  const parsed = await parseFile(type, buffer, file.name);
  const fileErrors = parsed.issues.filter((i) => i.level === "error");
  if (fileErrors.length) {
    return { ok: false, error: "The file could not be imported.", issues: parsed.issues };
  }

  const issues: FileIssue[] = [...parsed.issues];
  if (type === "COMMISSION_BILL") {
    const { data: sameBatch } = await supabase
      .from("import_batches")
      .select("id")
      .eq("import_type", "COMMISSION_BILL")
      .eq("status", "APPLIED")
      .eq("agency_code", parsed.agencyCode!)
      .eq("reporting_period", parsed.reportingPeriod!)
      .eq("batch_label", parsed.batchLabel!)
      .maybeSingle();
    if (sameBatch) {
      return {
        ok: false,
        error: `The ${parsed.batchLabel} batch of ${parsed.reportingPeriod!.slice(5, 7)}/${parsed.reportingPeriod!.slice(0, 4)} for agency ${parsed.agencyCode} has already been imported.`,
        existingBatchId: sameBatch.id,
      };
    }
  }
  if (type === "PREMIUM_DUE_LIST") {
    const { data: sameMonth } = await supabase
      .from("import_batches")
      .select("id")
      .eq("import_type", "PREMIUM_DUE_LIST")
      .eq("status", "APPLIED")
      .eq("agency_code", parsed.agencyCode!)
      .eq("reporting_period", parsed.reportingPeriod!)
      .limit(1);
    if (sameMonth?.length) {
      issues.push({
        level: "warning",
        message: "A due list for this agency and month was already applied. Unchanged policies will show as unchanged; nothing is applied twice.",
      });
    }
  }

  const snapshot = await loadSnapshot(ctx, parsed);
  const { records, counts } = reconcile(parsed, snapshot);

  const { data: batch, error: batchError } = await supabase
    .from("import_batches")
    .insert({
      import_type: type,
      original_filename: file.name.slice(0, 200),
      file_sha256: sha256,
      agency_code: parsed.agencyCode,
      reporting_period: parsed.reportingPeriod,
      batch_label: parsed.batchLabel,
      source_document_id: parsed.sourceDocumentId,
      status: "STAGED",
      total_records: counts.total,
      matched_records: counts.matched,
      new_records: counts.new,
      updated_records: counts.updated,
      unchanged_records: counts.unchanged,
      unmatched_records: counts.unmatched,
      invalid_records: counts.invalid,
      duplicate_records: counts.duplicate,
      review_records: counts.review,
      summary: { issues, meta: parsed.meta },
      uploaded_by: ctx.userId,
    })
    .select("id")
    .single();
  if (batchError || !batch) {
    if (batchError?.code === "23505") return { ok: false, error: "This file was just uploaded. Refresh the import history." };
    return { ok: false, error: `Could not create the import: ${batchError?.message ?? "unknown error"}` };
  }

  try {
    for (const part of chunk(records, 500)) {
      const { error } = await supabase
        .from("import_staging_records")
        .insert(part.map((r) => ({ ...r, batch_id: batch.id })));
      if (error) throw new Error(error.message);
    }

    const path = `${batch.id}/${safeStorageName(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from("imports")
      .upload(path, bytes, { contentType: contentTypeFor(file.name), upsert: false });
    if (!uploadError) await supabase.from("import_batches").update({ storage_path: path }).eq("id", batch.id);
    else console.error("Original file upload failed", uploadError.message);
  } catch (e) {
    await supabase.from("import_batches").delete().eq("id", batch.id);
    return { ok: false, error: `Could not stage the records: ${(e as Error).message}` };
  }

  const codes = [...new Set(records.map((r) => r.agency_code).filter(Boolean))] as string[];
  if (codes.length) {
    await supabase
      .from("agency_codes")
      .upsert(codes.map((code) => ({ code, label: "Detected from import" })), { onConflict: "code", ignoreDuplicates: true });
  }

  await writeAudit(ctx, "import.staged", "import_batch", batch.id, {
    import_type: type,
    filename: file.name,
    ...counts,
  });
  return { ok: true, batchId: batch.id };
}

/** Recomputes the counters after decisions change. */
export async function refreshBatchCounts(ctx: AdminContext, batchId: string) {
  const { data } = await ctx.supabase
    .from("import_staging_records")
    .select("decision")
    .eq("batch_id", batchId)
    .eq("decision", "PENDING");
  await ctx.supabase.from("import_batches").update({ review_records: data?.length ?? 0 }).eq("id", batchId);
}
