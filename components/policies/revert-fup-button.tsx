"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/primitives";
import { formatMonth } from "@/lib/utils/format";
import { revertFupAction } from "@/app/(admin)/fup-requests/actions";

/** "Move F.U.P. back" — undoes the last F.U.P. change (e.g. a customer's self-update). */
export function RevertFupButton({
  policyId,
  fup,
  label = "Move F.U.P. back",
  size = "default",
}: {
  policyId: string;
  fup: string | null;
  label?: string;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useSafeTransition();
  if (!fup) return null;

  const confirm = () =>
    start(async () => {
      const res = await revertFupAction(policyId, reason);
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        return;
      }
      toast.success(`F.U.P. moved back to ${formatMonth(res.data!.fup)}`);
      setOpen(false);
      setReason("");
      router.refresh();
    });

  return (
    <>
      <Button variant="outline" size={size} onClick={() => setOpen(true)} disabled={pending}>
        <Undo2 /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move F.U.P. back?</DialogTitle>
            <DialogDescription>
              F.U.P. {formatMonth(fup)} goes back to its previous value (from the policy history, or one installment earlier). The change is
              saved in history; the customer sees your note.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`revert-${policyId}`}>Note for the customer (optional)</Label>
            <Input
              id={`revert-${policyId}`}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Payment not received by LIC yet"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={pending} onClick={confirm}>
              {pending && <Loader2 className="animate-spin" />} Move back
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
