"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/primitives";
import { approveFupRequestAction, rejectFupRequestAction } from "@/app/(admin)/fup-requests/actions";

/** Approve / Reject buttons for a customer's payment report. */
export function FupRequestActions({ requestId, label }: { requestId: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  const approve = () =>
    start(async () => {
      const res = await approveFupRequestAction(requestId);
      if (!res.ok) toast.error(res.error, { duration: 8000 });
      else {
        toast.success(`F.U.P. updated — ${label}`);
        router.refresh();
      }
    });
  const reject = () =>
    start(async () => {
      const res = await rejectFupRequestAction(requestId, reason);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Request rejected — the customer will see your reason");
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <div className="flex shrink-0 gap-2">
      <Button size="sm" variant="success" disabled={pending} onClick={approve}>
        {pending ? <Loader2 className="animate-spin" /> : <Check />} Approve
      </Button>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => setOpen(true)}>
        <X /> Reject
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject payment report</DialogTitle>
            <DialogDescription>The customer sees this reason on their portal.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={`reason-${requestId}`}>Reason</Label>
            <Input
              id={`reason-${requestId}`}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Payment not yet received by LIC"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={pending} onClick={reject}>
              {pending && <Loader2 className="animate-spin" />} Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
