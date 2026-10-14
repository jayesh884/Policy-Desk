import { CalendarCheck2, FilePlus2, MinusCircle, PencilLine, ReceiptIndianRupee, SkipForward, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { ImportImpact } from "@/lib/services/import-impact";

/** Prominent "what will happen on Apply" summary shown before anything is written. */
export function ImpactSummary({ impact, importType }: { impact: ImportImpact; importType: string }) {
  const items = [
    { label: "New policies to add", value: impact.newPolicies, icon: FilePlus2, tone: "text-sky-700 bg-sky-50 ring-sky-100" },
    { label: "F.U.P. updates", value: impact.fupUpdates, icon: CalendarCheck2, tone: "text-emerald-700 bg-emerald-50 ring-emerald-100", hide: importType === "COMMISSION_BILL" },
    { label: "Other field updates", value: impact.otherUpdates, icon: PencilLine, tone: "text-violet-700 bg-violet-50 ring-violet-100", hide: importType === "COMMISSION_BILL" },
    { label: "Commission rows to record", value: impact.commissionRows, icon: ReceiptIndianRupee, tone: "text-teal-700 bg-teal-50 ring-teal-100", hide: importType !== "COMMISSION_BILL" },
    { label: "No change", value: impact.unchanged, icon: MinusCircle, tone: "text-slate-600 bg-slate-50 ring-slate-100", hide: importType === "COMMISSION_BILL" },
    { label: "Skipped", value: impact.skipped, icon: SkipForward, tone: "text-slate-600 bg-slate-50 ring-slate-100" },
    { label: "Need your decision", value: impact.pending, icon: TriangleAlert, tone: "text-amber-700 bg-amber-50 ring-amber-100" },
  ].filter((i) => !i.hide);

  return (
    <section className="mb-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 via-white to-sky-50/60 p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold text-slate-900">Summary — what “Apply import” will do</h2>
      <p className="mt-0.5 text-sm text-slate-500">Nothing has been saved yet. Review the records below, then apply.</p>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {items.map((i) => (
          <div key={i.label} className="flex min-w-0 items-center gap-3 rounded-xl border border-white bg-white/90 p-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1", i.tone)}>
              <i.icon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="tabular block text-xl font-bold leading-none text-slate-900">{i.value}</span>
              <span className="mt-1 block text-[11.5px] leading-tight text-slate-500">{i.label}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function impactSentence(i: ImportImpact, importType: string): string {
  const parts: string[] = [];
  if (i.newPolicies) parts.push(`${i.newPolicies} new ${i.newPolicies === 1 ? "policy" : "policies"} will be added`);
  if (importType !== "COMMISSION_BILL" && i.fupUpdates) parts.push(`${i.fupUpdates} F.U.P. ${i.fupUpdates === 1 ? "update" : "updates"}`);
  if (importType !== "COMMISSION_BILL" && i.otherUpdates) parts.push(`${i.otherUpdates} other ${i.otherUpdates === 1 ? "update" : "updates"}`);
  if (i.commissionRows) parts.push(`${i.commissionRows} commission rows recorded`);
  if (i.skipped) parts.push(`${i.skipped} skipped`);
  return parts.length ? `${parts.join(", ")}.` : "No changes will be made.";
}
