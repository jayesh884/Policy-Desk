"use client";
import { isQueued, runOrQueue, toastQueued } from "@/lib/offline/outbox";

import { useSafeTransition } from "@/lib/hooks/use-safe-transition";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Ruler, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@/components/ui/primitives";
import { bmi } from "@/lib/leads/schema";


/** Height / weight as on LIC's record, kept for revivals; editable in place. */
export function HeightWeightCard({ policyId, height, weight }: { policyId: string; height: number | null; weight: number | null }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [h, setH] = useState(height?.toString() ?? "");
  const [w, setW] = useState(weight?.toString() ?? "");
  const [pending, start] = useSafeTransition();
  const save = () =>
    start(async () => {
      const res = await runOrQueue("setHeightWeight", "Height / weight", policyId, h, w);
      if (isQueued(res)) {
        setEdit(false);
        return toastQueued();
      }
      if (!res.ok) return void toast.error(res.error);
      toast.success("Height / weight saved");
      setEdit(false);
      router.refresh();
    });
  const b = bmi(edit ? h : height, edit ? w : weight);
  return (
    <Card className="mt-4 overflow-hidden">
      <div className="h-1 bg-teal-500" />
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-600 ring-1 ring-teal-100">
              <Ruler className="h-4 w-4" />
            </span>
            Height & weight (LIC record)
          </CardTitle>
          <CardDescription>As recorded with LIC — handy when you file a revival. Changes are kept in the update history.</CardDescription>
        </div>
        {!edit && (
          <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
            <Pencil /> Edit
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {edit ? (
          <form
            className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="hw-h">Height (cm)</Label>
              <Input id="hw-h" inputMode="decimal" className="h-11" value={h} onChange={(e) => setH(e.target.value.replace(/[^\d.]/g, ""))} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hw-w">Weight (kg)</Label>
              <Input id="hw-w" inputMode="decimal" className="h-11" value={w} onChange={(e) => setW(e.target.value.replace(/[^\d.]/g, ""))} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="h-11" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <Save />} Save
              </Button>
              <Button type="button" variant="ghost" className="h-11" onClick={() => { setEdit(false); setH(height?.toString() ?? ""); setW(weight?.toString() ?? ""); }}>
                <X /> Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-3 gap-4">
            {[
              ["Height", height !== null ? `${height} cm` : "—"],
              ["Weight", weight !== null ? `${weight} kg` : "—"],
              ["BMI", b || "—"],
            ].map(([k, val]) => (
              <div key={k}>
                <dt className="text-xs font-medium text-neutral-500">{k}</dt>
                <dd className="tabular mt-1 text-lg font-semibold tracking-[-0.02em] text-neutral-950">{val}</dd>
              </div>
            ))}
          </dl>
        )}
        {edit && b && <p className="mt-2 text-xs text-neutral-500">BMI will be {b}</p>}
      </CardContent>
    </Card>
  );
}
