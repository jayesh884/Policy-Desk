"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/primitives";
import { MANUAL_STATUSES } from "@/lib/utils/policy-status";
import { cn } from "@/lib/utils/cn";


const CHOICES: { value: string; label: string; hint: string }[] = [
  ...Object.entries(MANUAL_STATUSES).map(([value, s]) => ({ value, label: s.label, hint: s.detail })),
  { value: "", label: "No mark (LIC rules)", hint: "Status follows F.U.P., grace, lapse and maturity again" },
];

/** Pick surrendered / FP cheque dishonour / death claim / closed for one policy or a selection. */
export function ManualStatusDialog({
  ids,
  current = null,
  currentNote = null,
  open,
  onOpenChange,
  onDone,
}: {
  ids: string[];
  current?: string | null;
  currentNote?: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(current ?? "SURRENDERED");
  const [note, setNote] = useState(currentNote ?? "");
  const [pending, start] = useSafeTransition();

  useEffect(() => {
    if (open) {
      setValue(current ?? "SURRENDERED");
      setNote(currentNote ?? "");
    }
  }, [open, current, currentNote]);

  const save = () =>
    start(async () => {
      const res = await runOrQueue("setManualStatus", `Status for ${ids.length} ${ids.length === 1 ? "policy" : "policies"}`, ids, value || null, note);
      if (isQueued(res)) {
        toastQueued();
        onOpenChange(false);
        onDone?.();
        return;
      }
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        return;
      }
      const label = value ? MANUAL_STATUSES[value].label : "LIC rules";
      toast.success(ids.length === 1 ? `Status: ${label}` : `${res.data!.updated} of ${ids.length} policies set to ${label}`);
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ids.length === 1 ? "Set policy status" : `Set status for ${ids.length} policies`}</DialogTitle>
          <DialogDescription>
            A marked policy shows in red, leaves dues and reminders, and its status overrides the LIC-rule status. Every change is kept in the
            policy history.
          </DialogDescription>
        </DialogHeader>
        <div role="radiogroup" className="grid gap-2">
          {CHOICES.map((c) => {
            const on = value === c.value;
            const red = c.value !== "";
            return (
              <button
                key={c.value || "none"}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setValue(c.value)}
                className={cn(
                  "flex items-start gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors",
                  on
                    ? red
                      ? "bg-red-50 ring-2 ring-red-400"
                      : "bg-emerald-50 ring-2 ring-emerald-400"
                    : "bg-white ring-slate-200 hover:bg-slate-50",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                    on ? (red ? "border-red-500 bg-red-500 text-white" : "border-emerald-500 bg-emerald-500 text-white") : "border-slate-300",
                  )}
                >
                  {on && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-sm font-semibold", red ? "text-red-700" : "text-emerald-700")}>{c.label}</span>
                  <span className="block text-xs text-slate-500">{c.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {value && (
          <div className="space-y-1.5">
            <Label htmlFor="manual-status-note">Note (optional)</Label>
            <Input
              id="manual-status-note"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Surrender value paid on 12/10/2026"
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant={value ? "destructive" : "default"} disabled={pending} onClick={save}>
            {pending && <Loader2 className="animate-spin" />} Save status
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Button + dialog for the policy page. */
export function ManualStatusButton({ policyId, current, note }: { policyId: string; current: string | null; note: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn(current && "border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800")}
      >
        <Flag /> {current ? MANUAL_STATUSES[current]?.label ?? "Status" : "Set status"}
      </Button>
      <ManualStatusDialog ids={[policyId]} current={current} currentNote={note} open={open} onOpenChange={setOpen} />
    </>
  );
}
