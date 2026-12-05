"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";

import { useRouter } from "next/navigation";
import { CalendarCheck2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { formatDate, formatMonth } from "@/lib/utils/format";
import { dueDateFromFup, nextFupMonth } from "@/lib/utils/normalize";


/** "Mark premium paid" — advances F.U.P. by one installment of the payment mode. */
export function UpdateFupButton({
  policyId,
  fup,
  mode,
  doc,
}: {
  policyId: string;
  fup: string | null;
  mode: string | null;
  doc: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const next = nextFupMonth(fup, mode);
  if (!fup) return null;

  const nextDue = next ? dueDateFromFup(next, doc) : null;
  return (
    <ConfirmDialog
      title="Mark premium paid?"
      description={
        next ? (
          <>
            <span className="block">
              F.U.P. will move from <strong>{formatMonth(fup)}</strong> to <strong>{formatMonth(next)}</strong> ({mode} installment). The next
              due date becomes <strong>{formatDate(nextDue)}</strong>.
            </span>
            <span className="mt-2 block">The change is saved in the policy history. The next LIC Premium Due List will confirm it.</span>
          </>
        ) : (
          "Set the payment mode on this policy first (Monthly, Quarterly, Half-Yearly or Yearly)."
        )
      }
      confirmLabel="Update F.U.P."
      disabled={pending || !next}
      onConfirm={() =>
        start(async () => {
          const res = await runOrQueue("markPremiumPaid", `Premium paid (F.U.P. ${formatMonth(fup)})`, policyId, fup);
          if (isQueued(res)) return toastQueued();
          if (!res.ok) toast.error(res.error);
          else {
            toast.success(`F.U.P. updated to ${formatMonth(res.data!.fup)}`);
            router.refresh();
          }
        })
      }
      trigger={
        <Button variant="success" disabled={pending || !next} title={next ? undefined : "Payment mode needed"}>
          {pending ? <Loader2 className="animate-spin" /> : <CalendarCheck2 />} Mark premium paid
        </Button>
      }
    />
  );
}
