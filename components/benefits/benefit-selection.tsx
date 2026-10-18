"use client";

import { useRef } from "react";
import { FileSpreadsheet, MessageCircle } from "lucide-react";
import { benefitMessage } from "@/lib/messages/templates";
import { useMessageKit, useMessageLang, useSendMessage } from "@/components/messages/message-kit";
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

/** WhatsApp button for one SB / maturity row (template + image in the chosen language). */
export function BenefitSendButton({ b, mobile }: { b: { kind: "sb" | "maturity"; name: string; policy_number: string; date: string; amount: number | null }; mobile: string }) {
  const kit = useMessageKit();
  const lang = useMessageLang();
  const send = useSendMessage();
  return (
    <button
      type="button"
      onClick={() => send(benefitMessage(kit.templates, lang, b), mobile)}
      aria-label={`WhatsApp ${b.name}`}
      title="Send on WhatsApp"
      className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 transition-colors hover:bg-emerald-100"
    >
      <MessageCircle className="h-4 w-4" />
    </button>
  );
}
