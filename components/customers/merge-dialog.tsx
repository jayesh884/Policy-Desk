"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GitMerge, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CustomerPicker, type PickedCustomer } from "./customer-picker";
import { mergeCustomerAction } from "@/app/(admin)/customers/actions";

export function MergeCustomerDialog({ sourceId, sourceName }: { sourceId: string; sourceName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<PickedCustomer | null>(null);
  const [pending, start] = useTransition();

  const merge = () =>
    start(async () => {
      if (!target) return;
      const res = await mergeCustomerAction(sourceId, target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Policies moved to ${target.full_name}`);
      setOpen(false);
      router.push(`/customers/${target.id}`);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <GitMerge /> Merge
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge into another customer</DialogTitle>
          <DialogDescription>
            All policies of <strong>{sourceName}</strong> will move to the customer you choose, and this profile will be marked
            inactive. The change is recorded in the policy history.
          </DialogDescription>
        </DialogHeader>
        <CustomerPicker value={target} onChange={setTarget} excludeId={sourceId} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={merge} disabled={!target || pending}>
            {pending && <Loader2 className="animate-spin" />} Merge
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
