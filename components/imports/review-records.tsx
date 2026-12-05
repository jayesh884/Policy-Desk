"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Check, Info, Loader2, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { CLASSIFICATION, DECISION, FIELD_LABEL, FLAG_LABEL } from "@/lib/constants";
import { displayFieldValue } from "@/lib/utils/display";
import { formatDate, formatINR, formatMonth } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { setDecisionAction } from "@/app/(admin)/imports/actions";

export interface StagingRow {
  id: string;
  row_number: number;
  agency_code: string | null;
  policy_number: string | null;
  source_values: Record<string, unknown>;
  normalized_values: Record<string, unknown>;
  matched_policy_id: string | null;
  classification: string;
  action: string;
  proposed_changes: Record<string, { old: string | null; new: string | null }>;
  validation_errors: string[];
  conflict_details: string[];
  notes: string[];
  decision: string;
  apply_result: string | null;
}

const HIDDEN_FIELDS = new Set(["policy.first_unpaid_premium_source", "policy.due_list_month", "policy.due_list_installments", "policy.due_list_total_premium", "policy.due_list_flag"]);

function holderName(r: StagingRow): string {
  const n = r.normalized_values;
  const s = r.source_values;
  return String(n.policyholder_name ?? s.Name ?? s["PH Name"] ?? s["Name of Assured"] ?? s.text ?? "—");
}

function Summary({ r, importType }: { r: StagingRow; importType: string }) {
  const n = r.normalized_values as Record<string, string | number | null>;
  if (!Object.keys(n).length) return null;
  if (importType === "PREMIUM_DUE_LIST") {
    return (
      <p className="tabular text-xs text-muted-foreground">
        D.o.C {formatDate(n.date_of_commencement as string)} · {n.plan_term} · {n.payment_mode} · FUP{" "}
        <span className="font-medium text-foreground">{formatMonth(n.first_unpaid_premium as string)}</span>
        {n.flag ? ` · ${FLAG_LABEL[n.flag as string] ?? n.flag}` : ""} · {n.installments_due} × {formatINR(n.installment_premium)} ={" "}
        {formatINR(n.total_premium)}
      </p>
    );
  }
  if (importType === "COMMISSION_BILL") {
    return (
      <p className="tabular text-xs text-muted-foreground">
        {n.plan_term} · DueDt <span className="font-medium text-foreground">{formatDate(n.due_date as string)}</span> · Risk{" "}
        {formatDate(n.risk_date as string)} · {n.cbo} · Adj {formatDate(n.adjustment_date as string)} · Premium {formatINR(n.premium)} ·
        Commn. <span className="font-medium text-foreground">{formatINR(n.commission)}</span>
      </p>
    );
  }
  return (
    <p className="tabular text-xs text-muted-foreground">
      FUP {formatMonth(n.first_unpaid_premium as string)} · SA {formatINR(n.sum_assured, true)} · {n.plan_term_premium_term ?? "—"} · D.O.C.{" "}
      {formatDate(n.date_of_commencement as string)} · {n.payment_mode ?? "—"} {formatINR(n.premium_amount)} · DOB{" "}
      {formatDate(n.date_of_birth as string)}
      {n.mobile_number ? ` · ${n.mobile_number}` : ""}
    </p>
  );
}

export function ReviewRecords({
  batchId,
  importType,
  staged,
  records,
}: {
  batchId: string;
  importType: string;
  staged: boolean;
  records: StagingRow[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useSafeTransition();

  const decide = (ids: string[], decision: "APPROVED" | "REJECTED") => {
    setBusyId(ids.length === 1 ? ids[0] : "bulk");
    start(async () => {
      const res = await setDecisionAction(batchId, ids, decision);
      setBusyId(null);
      if (!res.ok) toast.error(res.error);
      else {
        setSelected(new Set());
        router.refresh();
      }
    });
  };

  if (!records.length) return <EmptyState icon={Check} title="Nothing here" description="No records in this view." />;

  const canApprove = (r: StagingRow) =>
    r.validation_errors.length === 0 && !["INVALID", "DUPLICATE"].includes(r.classification) && r.action !== "NONE";
  const selectable = records.filter((r) => staged && canApprove(r));

  return (
    <div>
      {staged && selectable.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={selected.size > 0 && selected.size === selectable.length}
              onChange={(e) => setSelected(e.target.checked ? new Set(selectable.map((r) => r.id)) : new Set())}
            />
            Select all on this page
          </label>
          {selected.size > 0 && (
            <>
              <span className="text-muted-foreground">{selected.size} selected</span>
              <Button size="sm" variant="success" disabled={pending} onClick={() => decide([...selected], "APPROVED")}>
                {busyId === "bulk" ? <Loader2 className="animate-spin" /> : <Check />} Approve
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => decide([...selected], "REJECTED")}>
                <X /> Skip
              </Button>
            </>
          )}
        </div>
      )}
      <ul className="divide-y">
        {records.map((r) => {
          const cls = CLASSIFICATION[r.classification];
          const dec = DECISION[r.decision];
          const changes = Object.entries(r.proposed_changes).filter(([k]) => !HIDDEN_FIELDS.has(k));
          return (
            <li
              key={r.id}
              className={cn("flex gap-3 px-4 py-3 md:px-5", r.decision === "PENDING" && staged && "bg-amber-50/40")}
            >
              {staged && (
                <input
                  type="checkbox"
                  aria-label={`Select row ${r.row_number}`}
                  className="mt-1 h-4 w-4 shrink-0"
                  disabled={!canApprove(r)}
                  checked={selected.has(r.id)}
                  onChange={(e) =>
                    setSelected((s) => {
                      const next = new Set(s);
                      if (e.target.checked) next.add(r.id);
                      else next.delete(r.id);
                      return next;
                    })
                  }
                />
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="tabular text-xs text-muted-foreground">#{r.row_number}</span>
                  {r.matched_policy_id ? (
                    <Link href={`/policies/${r.matched_policy_id}`} className="tabular font-medium text-primary hover:underline">
                      {r.policy_number}
                    </Link>
                  ) : (
                    <span className="tabular font-medium">{r.policy_number ?? "—"}</span>
                  )}
                  <span className="truncate text-sm">{holderName(r)}</span>
                  {r.agency_code && <span className="text-xs text-muted-foreground">({r.agency_code})</span>}
                  <Badge variant={cls?.variant ?? "neutral"}>{cls?.label ?? r.classification}</Badge>
                  {!staged && r.apply_result ? (
                    <Badge variant="outline">{r.apply_result.replace(/_/g, " ").toLowerCase()}</Badge>
                  ) : (
                    <Badge variant={dec.variant}>{dec.label}</Badge>
                  )}
                </div>

                <Summary r={r} importType={importType} />

                {changes.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {changes.map(([field, c]) => (
                      <li
                        key={field}
                        className={cn(
                          "inline-flex flex-wrap items-center gap-1 rounded-md border px-2 py-1 text-xs",
                          field === "policy.first_unpaid_premium" ? "border-emerald-200 bg-emerald-50" : "bg-muted/40",
                        )}
                      >
                        <span className="font-medium">{FIELD_LABEL[field] ?? field}:</span>
                        <span className="tabular text-muted-foreground line-through decoration-muted-foreground/40">
                          {displayFieldValue(field, c.old)}
                        </span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="tabular font-medium">{displayFieldValue(field, c.new)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {r.validation_errors.map((e) => (
                  <p key={e} className="flex items-start gap-1.5 text-xs text-red-700">
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {e}
                  </p>
                ))}
                {r.conflict_details.map((e) => (
                  <p key={e} className="flex items-start gap-1.5 text-xs text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {e}
                  </p>
                ))}
                {r.notes.map((e) => (
                  <p key={e} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {e}
                  </p>
                ))}
                {typeof r.source_values.text === "string" && r.validation_errors.length > 0 && (
                  <p className="break-all rounded bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                    Page {String(r.source_values.page)}: {r.source_values.text}
                  </p>
                )}
              </div>

              {staged && canApprove(r) && (
                <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-start">
                  <Button
                    size="sm"
                    variant={r.decision === "APPROVED" ? "success" : "outline"}
                    disabled={pending}
                    onClick={() => decide([r.id], "APPROVED")}
                    aria-label={`Approve row ${r.row_number}`}
                  >
                    {busyId === r.id ? <Loader2 className="animate-spin" /> : <Check />}
                    <span className="hidden sm:inline">Approve</span>
                  </Button>
                  <Button
                    size="sm"
                    variant={r.decision === "REJECTED" ? "secondary" : "ghost"}
                    disabled={pending}
                    onClick={() => decide([r.id], "REJECTED")}
                    aria-label={`Skip row ${r.row_number}`}
                  >
                    <X />
                    <span className="hidden sm:inline">Skip</span>
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
