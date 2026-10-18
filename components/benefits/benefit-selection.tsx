"use client";

import { useRef } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createSelection, SelectionBarShell, Tick } from "@/components/selection";

/** Ticked survival-benefit / maturity rows on the Benefits page. */
const { store, useSel } = createSelection("benefit-selection-v1");

export type BenefitItem = { k: string; n: string; h: string };

export function BenefitTick({ item }: { item: BenefitItem }) {
  const sel = useSel();
  return <Tick state={sel.has(item.k)} onChange={(on) => store.toggle(item.k, { n: item.n, h: item.h }, on)} label={`Select ${item.n} ${item.h}`} />;
}

/** "Select all on this page" with a mixed state. */
export function BenefitPageTick({ items }: { items: BenefitItem[] }) {
  const sel = useSel();
  const on = items.filter((i) => sel.has(i.k)).length;
  const state: boolean | "some" = on === 0 ? false : on === items.length ? true : "some";
  return (
    <span className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
      <Tick state={state} onChange={(v) => store.setMany(items.map((i) => ({ id: i.k, e: { n: i.n, h: i.h } })), v)} label="Select all on this page" />
      Select all on this page
    </span>
  );
}

export function BenefitSelectionBar() {
  const sel = useSel();
  const formRef = useRef<HTMLFormElement>(null);
  if (!sel.size) return null;
  return (
    <>
      <SelectionBarShell count={sel.size} onClear={() => store.clear()}>
        <Button size="sm" variant="outline" onClick={() => formRef.current?.submit()}>
          <FileSpreadsheet /> Export Excel
        </Button>
      </SelectionBarShell>
      {/* POST keeps long selections out of the URL; the response downloads as a file. */}
      <form ref={formRef} method="post" action="/benefits/export" className="hidden">
        <input type="hidden" name="keys" value={[...sel.keys()].join(",")} readOnly />
      </form>
    </>
  );
}
