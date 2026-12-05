"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";

import { useRouter } from "next/navigation";
import { CheckCheck, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/dialog";
import { CLASSIFICATION } from "@/lib/constants";
import { applyImportAction, bulkDecisionAction, discardImportAction } from "@/app/(admin)/imports/actions";

export function ReviewActions({
  batchId,
  pending,
  importType,
  classCounts,
  impactText,
}: {
  batchId: string;
  pending: number;
  importType: string;
  classCounts: Record<string, number>;
  impactText: string;
}) {
  const router = useRouter();
  const [busy, start] = useSafeTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Something went wrong");
      else {
        toast.success(success);
        router.refresh();
      }
    });

  const bulkable = ["NEW_POLICY", "CONFLICT", "MANUAL_REVIEW"].filter((k) => classCounts[k]);

  return (
    <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="text-sm">
        {pending > 0 ? (
          <p>
            <span className="font-semibold text-amber-700">{pending} record{pending === 1 ? "" : "s"}</span> need your decision before
            this import can be applied.
          </p>
        ) : (
          <p className="text-emerald-700">All records are decided. Review the approved changes and apply.</p>
        )}
        {bulkable.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {bulkable.map((k) => (
              <span key={k} className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => bulkDecisionAction(batchId, k, "APPROVED"), `All "${CLASSIFICATION[k].label}" approved`)}
                >
                  <CheckCheck /> Approve all {CLASSIFICATION[k].label.toLowerCase()} ({classCounts[k]})
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => run(() => bulkDecisionAction(batchId, k, "REJECTED"), `All "${CLASSIFICATION[k].label}" skipped`)}
                >
                  Skip all
                </Button>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <ConfirmDialog
          title="Discard this import?"
          description="Nothing from this file will be applied. The upload stays in the history as discarded and the same file can be uploaded again."
          confirmLabel="Discard"
          destructive
          disabled={busy}
          onConfirm={() => run(() => discardImportAction(batchId), "Import discarded")}
          trigger={
            <Button variant="outline" disabled={busy}>
              <Trash2 /> Discard
            </Button>
          }
        />
        <ConfirmDialog
          title="Apply approved records?"
          description={
            <>
              <span className="block font-medium text-slate-800">{impactText}</span>
              <span className="mt-2 block">
                {importType === "COMMISSION_BILL"
                  ? "Each paid DueDt moves that policy's F.U.P. to the next installment (forward only), with history."
                  : "Every change is saved with full history."}{" "}
                It runs as one transaction: if anything fails, nothing is changed.
              </span>
            </>
          }
          confirmLabel="Apply import"
          disabled={busy || pending > 0}
          onConfirm={() =>
            start(async () => {
              const res = await applyImportAction(batchId);
              if (!res.ok) toast.error(res.error, { duration: 10000 });
              else {
                toast.success("Import applied");
                router.refresh();
              }
            })
          }
          trigger={
            <Button variant="success" disabled={busy || pending > 0}>
              {busy ? <Loader2 className="animate-spin" /> : <Upload />} Apply import
            </Button>
          }
        />
      </div>
    </Card>
  );
}
