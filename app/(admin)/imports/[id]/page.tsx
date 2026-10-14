import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileDown, Info } from "lucide-react";
import { requireAdmin } from "@/lib/auth/admin";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { PageHeader, Pagination } from "@/components/ui/misc";
import { BATCH_STATUS, CLASSIFICATION, IMPORT_TYPE_LABEL } from "@/lib/constants";
import { formatDateTime, formatMonth } from "@/lib/utils/format";
import { buildHref, pageParam } from "@/lib/utils/search";
import { ReviewActions } from "@/components/imports/review-actions";
import { ReviewRecords, type StagingRow } from "@/components/imports/review-records";
import { ImpactSummary, impactSentence } from "@/components/imports/impact-summary";
import { computeImpact, type ImpactRow } from "@/lib/services/import-impact";
import type { FileIssue } from "@/lib/importers/types";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Review import" };
const PAGE_SIZE = 50;

export default async function ImportReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; page?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireAdmin();

  const page = pageParam(sp.page);
  const recordsQuery = (view: string) => {
    let q = supabase
      .from("import_staging_records")
      .select("*", { count: "exact" })
      .eq("batch_id", id)
      .order("row_number")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (view === "pending") q = q.eq("decision", "PENDING");
    else if (view !== "all" && CLASSIFICATION[view]) q = q.eq("classification", view);
    return q;
  };

  // Fetch in parallel; when the view is in the URL the record page can load at the same time.
  const [{ data: batch }, { data: all }, explicit] = await Promise.all([
    supabase.from("import_batches").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("import_staging_records")
      .select("classification, decision, action, proposed_changes, create_policy:normalized_values->create_policy")
      .eq("batch_id", id)
      .limit(10000),
    sp.view ? recordsQuery(sp.view) : Promise.resolve(null),
  ]);
  if (!batch) notFound();

  const byClass = new Map<string, number>();
  let pending = 0;
  for (const r of all ?? []) {
    byClass.set(r.classification, (byClass.get(r.classification) ?? 0) + 1);
    if (r.decision === "PENDING") pending++;
  }

  const staged = batch.status === "STAGED";
  const impact = computeImpact((all ?? []) as ImpactRow[]);
  const view = sp.view ?? (staged && pending > 0 ? "pending" : "all");
  const { data: records, count } = explicit ?? (await recordsQuery(view));

  const issues = ((batch.summary as { issues?: FileIssue[] })?.issues ?? []) as FileIssue[];
  const applied = (batch.summary as { applied?: Record<string, number> })?.applied;
  const meta = (batch.summary as { meta?: Record<string, unknown> })?.meta ?? {};

  const tabs = [
    ...(staged ? [{ key: "pending", label: "Needs review", count: pending }] : []),
    { key: "all", label: "All", count: all?.length ?? 0 },
    ...Object.keys(CLASSIFICATION)
      .filter((k) => byClass.get(k))
      .map((k) => ({ key: k, label: CLASSIFICATION[k].label, count: byClass.get(k)! })),
  ];

  const summary = [
    { label: "Total records", value: batch.total_records },
    { label: "Matched policies", value: batch.matched_records },
    { label: "New policy candidates", value: batch.new_records },
    { label: "Updates", value: batch.updated_records },
    { label: "Unchanged", value: batch.unchanged_records },
    { label: "Unmatched", value: batch.unmatched_records },
    { label: "Duplicates", value: batch.duplicate_records },
    { label: "Invalid", value: batch.invalid_records },
    { label: "Awaiting review", value: staged ? pending : 0, highlight: staged && pending > 0 },
  ];

  return (
    <>
      <PageHeader
        title={batch.original_filename}
        back={{ href: "/imports", label: "Imports" }}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge variant={BATCH_STATUS[batch.status].variant}>{BATCH_STATUS[batch.status].label}</Badge>
            <span>{IMPORT_TYPE_LABEL[batch.import_type]}</span>
            {batch.agency_code && <span>Agency {batch.agency_code}</span>}
            {batch.reporting_period && (
              <span>
                {batch.import_type === "PREMIUM_DUE_LIST" ? "Due month " : "Period "}
                {formatMonth(batch.reporting_period)}
                {batch.batch_label ? ` · ${batch.batch_label} batch` : ""}
              </span>
            )}
            <span>Uploaded {formatDateTime(batch.uploaded_at)}</span>
            {batch.applied_at && <span>Applied {formatDateTime(batch.applied_at)}</span>}
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href={`/imports/${id}/report`}>
                <Download /> Report CSV
              </a>
            </Button>
            {batch.storage_path && (
              <Button variant="outline" size="sm" asChild>
                <a href={`/imports/${id}/file`}>
                  <FileDown /> Original file
                </a>
              </Button>
            )}
          </>
        }
      />

      {issues.length > 0 && (
        <div className="mb-4 space-y-2">
          {issues.map((i) => (
            <Card
              key={i.message}
              className={cn(
                "flex items-start gap-3 p-3 text-sm",
                i.level === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800",
              )}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {i.message}
            </Card>
          ))}
        </div>
      )}

      {applied && (
        <Card className="mb-4 flex items-start gap-3 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Applied: {applied.policies_created} policies created, {applied.policies_updated} policies updated
            {batch.import_type === "COMMISSION_BILL" &&
              `, ${applied.commission_recorded} commission rows recorded (${applied.commission_already_recorded} already present)`}
            .
          </span>
        </Card>
      )}

      {staged && <ImpactSummary impact={impact} importType={batch.import_type} />}

      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5 2xl:grid-cols-9">
        {summary.map((s) => (
          <div
            key={s.label}
            className={cn("min-w-0 rounded-xl border bg-card p-3 shadow-card", s.highlight && "border-amber-300 bg-amber-50")}
          >
            <p className="tabular text-xl font-semibold">{s.value}</p>
            <p className="text-[11px] leading-tight text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {"extractedTotal" in meta && meta.grandTotal != null && (
        <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Info className="h-3.5 w-3.5" /> Rows total ₹{Number(meta.extractedTotal).toLocaleString("en-IN")} · PDF grand total ₹
          {String(meta.grandTotal)}
        </p>
      )}
      {"extractedCommission" in meta && meta.grandTotalCommission != null && (
        <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
          <Info className="h-3.5 w-3.5" /> Rows total: premium ₹{Number(meta.extractedPremium).toLocaleString("en-IN")}, commission ₹
          {Number(meta.extractedCommission).toLocaleString("en-IN")} · PDF grand total ₹{String(meta.grandTotalPremium)} / ₹
          {String(meta.grandTotalCommission)}
          {meta.processedOn ? ` · voucher processed ${String(meta.processedOn)}` : ""}
        </p>
      )}

      {staged && (
        <ReviewActions
          batchId={id}
          pending={pending}
          importType={batch.import_type}
          classCounts={Object.fromEntries(byClass)}
          impactText={impactSentence(impact, batch.import_type)}
        />
      )}

      <Card className="mt-4 overflow-hidden">
        <nav className="flex gap-1 overflow-x-auto border-b px-2 py-2" aria-label="Filter records">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={buildHref(`/imports/${id}`, { view: t.key })}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium",
                view === t.key ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label}
              <span className="tabular rounded-full bg-muted px-1.5 text-xs">{t.count}</span>
            </Link>
          ))}
        </nav>
        <ReviewRecords
          batchId={id}
          importType={batch.import_type}
          staged={staged}
          records={(records ?? []) as StagingRow[]}
        />
        {(count ?? 0) > PAGE_SIZE && (
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(p) => buildHref(`/imports/${id}`, { view, page: p })} />
        )}
      </Card>
    </>
  );
}
