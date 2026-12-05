"use client";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, GitMerge, Loader2 } from "lucide-react";
import { formatDate } from "@/lib/utils/format";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CustomerPicker, type PickedCustomer } from "./customer-picker";
import { mergeCustomerAction } from "@/app/(admin)/customers/actions";

export function MergeCustomerDialog({ sourceId, sourceName, sourceDob }: { sourceId: string; sourceName: string; sourceDob?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<PickedCustomer | null>(null);
  const [samePerson, setSamePerson] = useState(false);
  // Different DOBs mean different people (e.g. family members): those belong in a Family, not a merge.
  const dobDiffers = !!target && !!sourceDob && !!target.date_of_birth && target.date_of_birth !== sourceDob;
  const [pending, start] = useSafeTransition();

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
            Only for <strong>duplicate profiles of the same person</strong>. All policies of <strong>{sourceName}</strong> move to the
            customer you choose and this profile becomes inactive. For family members use <strong>Family → Add family policies</strong>{" "}
            instead — each person keeps their own profile and portal login.
          </DialogDescription>
        </DialogHeader>
        <CustomerPicker
          value={target}
          onChange={(c) => {
            setTarget(c);
            setSamePerson(false);
          }}
          excludeId={sourceId}
        />
        {dobDiffers && (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-start gap-2 font-medium">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Different date of birth ({formatDate(sourceDob)} vs {formatDate(target!.date_of_birth)}) — this looks like a different person.
              Close this and use Family to group them.
            </p>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={samePerson} onChange={(e) => setSamePerson(e.target.checked)} className="h-4 w-4" />
              It really is the same person (DOB was entered wrongly) — merge anyway
            </label>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={merge} disabled={!target || pending || (dobDiffers && !samePerson)}>
            {pending && <Loader2 className="animate-spin" />} Merge
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
