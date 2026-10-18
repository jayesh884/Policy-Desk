"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Flag } from "lucide-react";
import { PdfLanguageMenu, type PdfLang } from "@/components/pdf-language-menu";
import { Button } from "@/components/ui/button";
import { createSelection, SelectionBarShell } from "@/components/selection";
import { ManualStatusDialog } from "./manual-status-dialog";

/** Ticked policies on the Policy Master. */
const { store, useSel } = createSelection("policy-selection-v1");
export const selection = store;
export const useSelection = useSel;

/** Bottom bar while policies are ticked: export only those, or set their status. */
export function SelectionBar() {
  const sel = useSelection();
  const [statusOpen, setStatusOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fmtRef = useRef<HTMLInputElement>(null);
  const langRef = useRef<HTMLInputElement>(null);
  if (!sel.size) return null;
  const ids = [...sel.keys()];

  const exportAs = (format: "xlsx" | "pdf", lang: PdfLang = "en") => {
    if (!formRef.current || !fmtRef.current || !langRef.current) return;
    fmtRef.current.value = format;
    langRef.current.value = lang;
    formRef.current.submit();
  };

  return (
    <>
      <SelectionBarShell count={sel.size} onClear={() => selection.clear()}>
        <Button size="sm" variant="outline" onClick={() => exportAs("xlsx")}>
          <FileSpreadsheet /> Excel
        </Button>
        <PdfLanguageMenu size="sm" onPick={(lang) => exportAs("pdf", lang)} />
        <Button size="sm" variant="outline" className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800" onClick={() => setStatusOpen(true)}>
          <Flag /> Status
        </Button>
      </SelectionBarShell>
      {/* POST keeps long selections out of the URL; the response downloads as a file. */}
      <form ref={formRef} method="post" action="/policies/export" className="hidden">
        <input ref={fmtRef} type="hidden" name="format" defaultValue="xlsx" />
        <input ref={langRef} type="hidden" name="lang" defaultValue="en" />
        <input type="hidden" name="ids" value={ids.join(",")} readOnly />
      </form>
      <ManualStatusDialog ids={ids} open={statusOpen} onOpenChange={setStatusOpen} />
    </>
  );
}
