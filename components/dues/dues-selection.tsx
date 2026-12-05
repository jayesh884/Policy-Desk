"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarCheck2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createSelection, SelectionBarShell, Tick } from "@/components/selection";
import { formatMonth } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { previewBulkFupAction, type BulkFupPreviewRow } from "@/app/(admin)/policies/actions";

/*
 * Ticking only remembers the policy id in the browser (no server call). The popup loads
 * every ticked policy's current F.U.P. in one go when "Bulk F.U.P." is clicked.
 */
const { store, useSel } = createSelection<1>("dues-selection-v2");

/** Tick for one row; sits beside the row link with a large hit area. */
export function DuesTick({ id, label }: { id: string; label: string }) {
  const on = useSel().has(id);
  return (
    <div
      className="flex shrink-0 cursor-pointer items-center pl-4 pr-2 md:pl-5"
      onClick={() => store.toggle(id, 1, !on)}
    >
      <Tick state={on} onChange={(v) => store.toggle(id, 1, v)} label={`Select ${label}`} />
    </div>
  );
}

/** Tick / untick every policy on the current page. */
export function DuesPageTick({ ids }: { ids: string[] }) {
  const sel = useSel();
  const n = ids.filter((id) => sel.has(id)).length;
  const state = n === 0 ? false : n === ids.length ? true : "some";
  const set = (on: boolean) => store.setMany(ids.map((id) => ({ id, e: 1 as const })), on);
  return (
    <div className="flex cursor-pointer items-center gap-3 border-t bg-muted/30 py-2 pl-4 pr-4 text-xs text-muted-foreground md:pl-5 md:pr-5" onClick={() => set(state !== true)}>
      <Tick state={state} onChange={set} label="Select all on this page" />
      <span>{n ? `${n} of ${ids.length} on this page selected` : "Select all on this page"}</span>
    </div>
  );
}

/** "Bulk F.U.P." button (filter bar + bottom bar) with the confirm popup. */
export function BulkFupButton({ size = "default", className }: { size?: "default" | "sm"; className?: string }) {
  const sel = useSel();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<BulkFupPreviewRow[] | null>(null);
  const [loading, startLoad] = useSafeTransition();
  const [saving, startSave] = useSafeTransition();

  const ready = (rows ?? []).filter((r) => !r.reason);
  const skipped = (rows ?? []).length - ready.length;

  const openPopup = () => {
    setRows(null);
    setOpen(true);
    startLoad(async () => {
      const res = await previewBulkFupAction([...sel.keys()]).catch((e) => {
        setOpen(false);
        throw e;
      });
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        setOpen(false);
        return;
      }
      setRows(res.data!.rows);
    });
  };

  const confirm = () =>
    startSave(async () => {
      const res = await runOrQueue(
        "bulkMarkPremiumPaid",
        `Bulk F.U.P. for ${ready.length} ${ready.length === 1 ? "policy" : "policies"}`,
        ready.map((r) => ({ id: r.id, fup: r.fup! })),
      );
      if (isQueued(res)) {
        toastQueued();
        store.clear();
        setOpen(false);
        return;
      }
      if (!res.ok) {
        toast.error(res.error, { duration: 8000 });
        return;
      }
      const { updated, skipped: miss } = res.data!;
      if (miss.length) {
        toast.warning(`${updated} F.U.P. updated, ${miss.length} skipped`, {
          description: miss
            .slice(0, 6)
            .map((s) => `${s.policy_number}: ${s.reason}`)
            .join(" · "),
          duration: 10000,
        });
      } else toast.success(`F.U.P. moved forward for ${updated} ${updated === 1 ? "policy" : "policies"}`);
      store.clear();
      setOpen(false);
      router.refresh();
    });

  return (
    <>
      <Button
        size={size}
        variant="success"
        disabled={!sel.size}
        onClick={openPopup}
        title={sel.size ? undefined : "Tick policies in the list first"}
        className={cn("shrink-0", className)}
      >
        <CalendarCheck2 /> Bulk F.U.P.{sel.size ? ` (${sel.size})` : ""}
      </Button>

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {rows ? `Update F.U.P. for ${ready.length} ${ready.length === 1 ? "policy" : "policies"}?` : `Loading ${sel.size} policies…`}
            </DialogTitle>
            <DialogDescription>
              Each premium is marked paid and the F.U.P. moves forward by one installment of its mode. Every change is kept in the policy history.
            </DialogDescription>
          </DialogHeader>

          {loading || !rows ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Fetching current F.U.P. of the selected policies…
            </div>
          ) : (
            <div className="max-h-[55vh] overflow-auto rounded-lg ring-1 ring-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Old F.U.P.</th>
                    <th className="px-1 py-2" aria-label="to" />
                    <th className="px-3 py-2">New F.U.P.</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className={cn(r.reason && "bg-amber-50/60 text-slate-500")}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-800">{r.name}</p>
                        <p className="tabular text-xs text-slate-500">
                          {r.policy_number}
                          {r.mode ? ` · ${r.mode}` : ""}
                        </p>
                      </td>
                      <td className="tabular whitespace-nowrap px-3 py-2">{r.fup ? formatMonth(r.fup) : "—"}</td>
                      <td className="px-1 py-2 text-slate-400">
                        <ArrowRight className="h-4 w-4" />
                      </td>
                      <td className="tabular whitespace-nowrap px-3 py-2 font-semibold text-emerald-700">
                        {r.next ? formatMonth(r.next) : <span className="font-normal text-amber-700">{r.reason} · skipped</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows && skipped > 0 && (
            <p className="text-xs text-amber-700">
              {skipped} {skipped === 1 ? "policy" : "policies"} will be skipped (shown in yellow).
            </p>
          )}

          <DialogFooter>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                store.clear();
                setOpen(false);
              }}
              className="sm:mr-auto"
            >
              Clear selection
            </Button>
            <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="success" disabled={saving || loading || !ready.length} onClick={confirm}>
              {saving ? <Loader2 className="animate-spin" /> : <CalendarCheck2 />} Confirm update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Floating bar at the bottom while policies are ticked (handy after scrolling). */
export function DuesSelectionBar() {
  const sel = useSel();
  return (
    <SelectionBarShell count={sel.size} onClear={() => store.clear()}>
      <BulkFupButton size="sm" />
    </SelectionBarShell>
  );
}
