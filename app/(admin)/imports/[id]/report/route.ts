import { NextResponse } from "next/server";
import { requireAdminAction } from "@/lib/auth/admin";
import { writeAudit } from "@/lib/services/audit";
import { CLASSIFICATION, DECISION, FIELD_LABEL } from "@/lib/constants";

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV of every record with its classification, decision, errors, conflicts and proposed changes. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });

  let ctx;
  try {
    ctx = await requireAdminAction();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // RLS returns nothing for non-admins.
  const { supabase } = ctx;
  const { data: batch } = await supabase.from("import_batches").select("original_filename").eq("id", id).maybeSingle();
  if (!batch) return new NextResponse("Not found", { status: 404 });
  await writeAudit(ctx, "import.report_downloaded", "import_batch", id, { filename: batch.original_filename });

  const { data: rows, error } = await supabase
    .from("import_staging_records")
    .select("row_number, agency_code, policy_number, source_values, normalized_values, classification, decision, apply_result, proposed_changes, validation_errors, conflict_details, notes")
    .eq("batch_id", id)
    .order("row_number")
    .limit(10000);
  if (error) return new NextResponse(error.message, { status: 500 });

  const header = ["Row", "Agency Code", "Policy No.", "Name", "Classification", "Decision", "Result", "Proposed changes", "Errors", "Conflicts", "Notes", "Source"];
  const lines = [header.join(",")];
  for (const r of rows ?? []) {
    const n = r.normalized_values as Record<string, unknown>;
    const s = r.source_values as Record<string, unknown>;
    const changes = Object.entries(r.proposed_changes as Record<string, { old: unknown; new: unknown }>)
      .map(([k, c]) => `${FIELD_LABEL[k] ?? k}: ${c.old ?? "—"} -> ${c.new ?? "—"}`)
      .join("; ");
    lines.push(
      [
        r.row_number,
        r.agency_code,
        r.policy_number,
        n.policyholder_name ?? s.Name ?? s["PH Name"] ?? s["Name of Assured"] ?? "",
        CLASSIFICATION[r.classification]?.label ?? r.classification,
        DECISION[r.decision]?.label ?? r.decision,
        r.apply_result ?? "",
        changes,
        (r.validation_errors as string[]).join("; "),
        (r.conflict_details as string[]).join("; "),
        (r.notes as string[]).join("; "),
        typeof s.text === "string" ? s.text : JSON.stringify(s),
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const name = batch.original_filename.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9._-]+/g, "_");
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-import-report.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
